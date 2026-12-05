import { z } from "zod";
import { provinces } from "./index";
import { districtSlug } from "./organisation";

export const districtMapByteLimit = 512 * 1024;
const code = z.string().refine(value => provinces.some(item => item.code === value));
const httpsLink = z.string().max(500).refine(value => {
  try { const url = new URL(value); return !/[\u0000-\u0020\\]/.test(value) && url.protocol === "https:" && !url.username && !url.password && !url.port && !url.search && !url.hash; }
  catch { return false; }
});
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value);
export const districtSourceSchema = z.object({
  sourceUrl: httpsLink, licenseUrl: httpsLink, attribution: z.string().trim().min(1).max(500),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/), sourceDate: date, reviewedAt: date,
  visibleAttributionRequired: z.boolean().default(true),
  parentProvinceCodesVerified: z.literal(true), currentlyApplicable: z.literal(true),
}).strict();
const name = z.string().trim().min(2).max(100).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
// Accept only the explicit closed M/L rings emitted by the offline converter.
// This checks structure and nonzero area, not geographic accuracy or full topology.
function validRings(d: string): boolean {
  const rings = d.match(/M[^M]*Z/g) ?? [];
  if (!rings.length || rings.join("") !== d) return false;
  const coordinate = "(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?";
  const command = new RegExp(`([ML])(${coordinate}) (${coordinate})`, "g");
  for (const ring of rings) {
    const body = ring.slice(0,-1), matches = [...body.matchAll(command)];
    if (matches.map(match => match[0]).join("") !== body || matches.length < 4) return false;
    if (matches.some((match,index) => match[1] !== (index ? "L" : "M"))) return false;
    const points = matches.map(match => [Number(match[2]),Number(match[3])] as const);
    if (points.some(([x,y]) => !Number.isFinite(x) || !Number.isFinite(y) || x > 1000 || y > 700)) return false;
    const first = points[0], last = points.at(-1)!;
    if (first[0] !== last[0] || first[1] !== last[1]) return false;
    const area = points.slice(1).reduce((sum,point,index) => sum + (points[index][0]-first[0])*(point[1]-first[1]) - (point[0]-first[0])*(points[index][1]-first[1]),0);
    if (!Number.isFinite(area) || Math.abs(area) < 1e-8) return false;
  }
  return true;
}
export const districtMapSchema = z.object({
  provinceCode: code, viewBox: z.literal("0 0 1000 700"), source: districtSourceSchema,
  paths: z.array(z.object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).refine(value => value !== "haberler"),
    name, d: z.string().min(10).max(100000).regex(/^(?:M[0-9 .L]+Z)+$/),
  }).strict().refine(value => value.slug === districtSlug(value.name))).min(1).max(100),
}).strict().superRefine((value,context) => {
  if (new Set(value.paths.map(item => item.slug)).size !== value.paths.length) context.addIssue({code:"custom",message:"Duplicate district geometry"});
  for (const item of value.paths) {
    if (!validRings(item.d)) context.addIssue({code:"custom",message:"Invalid closed map ring"});
  }
  if (new TextEncoder().encode(JSON.stringify(value)).length > districtMapByteLimit) context.addIssue({code:"custom",message:"District map byte limit"});
});
export type DistrictMap = z.infer<typeof districtMapSchema>;
