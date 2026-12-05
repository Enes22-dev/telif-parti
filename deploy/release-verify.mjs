import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { releaseFiles } from "./release.mjs";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
function reject() { throw new Error("Source release verification failed"); }
function boundedFile(file, limit) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) reject();
  const bytes = readFileSync(file);
  if (bytes.length > limit) reject();
  return bytes;
}
function tar(args, limit) {
  const result = spawnSync("tar", args, { windowsHide: true, encoding: null, maxBuffer: limit, timeout: 30000 });
  if (result.status !== 0 || result.error || result.stdout.length > limit) reject();
  return result.stdout;
}
export function verifyRelease(root, archivePath) {
  root = path.resolve(root);
  const archive = path.resolve(root, archivePath);
  const name = path.basename(archive);
  const releaseDirectory = path.join(root, "releases");
  if (path.dirname(archive) !== releaseDirectory || !/^denemeparti-\d{8}T\d{9}Z\.tar\.gz$/.test(name)) reject();
  if (!lstatSync(releaseDirectory).isDirectory() || lstatSync(releaseDirectory).isSymbolicLink()) reject();
  const bytes = boundedFile(archive, 64 * 1024 * 1024);
  const sha256 = digest(bytes);
  if (boundedFile(`${archive}.sha256`, 256).toString("utf8").trim() !== `${sha256}  ${name}`) reject();
  const temporary = mkdtempSync(path.join(os.tmpdir(), "cem-release-verify-"));
  try {
    const snapshot = path.join(temporary, "source.tar.gz");
    writeFileSync(snapshot, bytes, { flag: "wx", mode: 0o600 });
    const tarVersion = tar(["--version"], 16384).toString("utf8");
    const bsdTar = tarVersion.startsWith("bsdtar ");
    if (!bsdTar && !tarVersion.includes("GNU tar")) reject();
    const names = tar(["-tzf", snapshot], 4 * 1024 * 1024).toString("utf8").trimEnd().split(/\r?\n/);
    const listing = tar(["-tvzf", snapshot], 8 * 1024 * 1024).toString("utf8").trimEnd().split(/\r?\n/);
    if (names.length !== listing.length || names.length > 20000) reject();
    const seen = new Set(), files = new Set(), directories = new Set();
    for (let index = 0; index < names.length; index++) {
      const name = names[index], directory = name.endsWith("/");
      if (!name.startsWith("./") || /[\\\x00-\x1f\x7f]/.test(name) || name.split("/").slice(1, directory ? -1 : undefined).some(part => !part || part === "." || part === ".." || part.includes(":"))) reject();
      const normalized = name.slice(2).replace(/\/$/, "").toLowerCase();
      if (seen.has(normalized) || listing[index][0] !== (directory ? "d" : "-")) reject();
      seen.add(normalized);
      if (!directory) files.add(name.slice(2));
      else directories.add(name.slice(2).replace(/\/$/, ""));
    }
    const manifest = JSON.parse(tar(["-xOzf", snapshot, "./release-manifest.json"], 4 * 1024 * 1024).toString("utf8"));
    if (manifest.format !== 1 || !Array.isArray(manifest.files) || manifest.files.length > 10000) reject();
    const expected = releaseFiles(root).map(file => file.split(path.sep).join("/"));
    const expectedDirectories = new Set([""]);
    for (const file of expected) { const parts = file.split("/"); for (let length = 1; length < parts.length; length++) expectedDirectories.add(parts.slice(0, length).join("/")); }
    if (directories.size !== expectedDirectories.size || [...directories].some(directory => !expectedDirectories.has(directory))) reject();
    if (manifest.files.length !== expected.length || files.size !== expected.length + 1 || !files.has("release-manifest.json")) reject();
    for (let index = 0; index < expected.length; index++) {
      const entry = manifest.files[index];
      if (!entry || entry.path !== expected[index] || !files.has(entry.path) || !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > 32 * 1024 * 1024 || !/^[a-f0-9]{64}$/.test(entry.sha256)) reject();
      const source = boundedFile(path.join(root, entry.path), 32 * 1024 * 1024);
      if (source.length !== entry.bytes || digest(source) !== entry.sha256) reject();
      const literal = `./${entry.path}`;
      const payload = tar(["-xOzf", snapshot, ...(bsdTar ? [literal.replace(/[?*\[\]\\]/g, "\\$&")] : ["--no-wildcards", literal])], Math.max(entry.bytes + 1, 1024));
      if (payload.length !== entry.bytes || digest(payload) !== entry.sha256) reject();
    }
    return { files: expected.length, sha256 };
  } finally {
    if (path.dirname(path.resolve(temporary)) !== path.resolve(os.tmpdir()) || !path.basename(temporary).startsWith("cem-release-verify-")) reject();
    rmSync(temporary, { recursive: true, force: true });
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) reject();
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    console.log(JSON.stringify(verifyRelease(root, process.argv[2])));
  } catch {
    console.error("Source release verification failed. Use an unchanged release:bundle output and matching source tree; no secret values are printed.");
    process.exitCode = 1;
  }
}
