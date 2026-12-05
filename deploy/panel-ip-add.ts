import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { ipEntrySchema } from "../packages/db/src/panel-security";

const [ip, target, ...extra] = process.argv.slice(2);
const parsed = ipEntrySchema.safeParse({ cidr: ip, label: "Operatör komutu" });
if (!parsed.success || extra.length || (target !== undefined && target !== "--vds")) {
  console.error("Geçerli bir IP veya CIDR girin. Kullanım: npm run panel:ip:add -- IP [--vds]");
  process.exit(2);
}

try {
  const options = { input: parsed.data.cidr, stdio: ["pipe", "inherit", "inherit"] as const, windowsHide: true };
  const result = target === "--vds"
    ? spawnSync("docker", [
      "compose", "--env-file", "deploy/.env", "-f", "deploy/compose.yml",
      "run", "--rm", "-T", "--no-deps", "migrate", "node", "deploy/container.mjs", "operator", "add-panel-ip",
    ], options)
    : runLocal();
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;

  function runLocal() {
    const owner = readFileSync(".local-data/local-admin/db-owner.private", "utf8").trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(owner)) throw new Error("Invalid local database secret");
    return spawnSync(process.execPath, ["--import", "tsx", "packages/db/src/operator.ts", "add-panel-ip"], {
      ...options,
      env: {
        ...process.env,
        DATABASE_URL: `postgresql://cem_migrator:${owner}@127.0.0.1:15432/cem?sslmode=disable`,
      },
    });
  }
} catch {
  console.error("IP eklenemedi. Yerel veritabanı kurulumunu veya VDS Docker yapılandırmasını kontrol edin.");
  process.exitCode = 1;
}
