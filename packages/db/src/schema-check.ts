import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";
import { normalizeSearch } from "@cem/core";
import type { PrismaClient } from "../generated/client";

const migrationSchema = z.object({ name: z.string().regex(/^\d{12}_[a-z0-9_]+$/), checksum: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const expectedSchema = z.array(migrationSchema).min(1).max(100).refine(rows => new Set(rows.map(row => row.name)).size === rows.length);
export function migrationInventory(directory = fileURLToPath(new URL("../prisma/migrations/", import.meta.url))) {
  const rows = readdirSync(directory, { withFileTypes: true }).filter(item => item.name !== "migration_lock.toml").map(item => {
    if (!item.isDirectory() || item.isSymbolicLink() || !/^\d{12}_[a-z0-9_]+$/.test(item.name)) throw new Error("Invalid migration inventory");
    const file = path.join(directory, item.name, "migration.sql"), stat = lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 1024 * 1024) throw new Error("Invalid migration inventory");
    return { name: item.name, checksum: createHash("sha256").update(readFileSync(file)).digest("hex") };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return expectedSchema.parse(rows);
}
const requiredIndexes = [
  { name: "Content_scope_updatedAt_id_idx", table: "Content", columns: ["scope", "updatedAt", "id"] },
  { name: "Content_scope_kind_status_updatedAt_id_idx", table: "Content", columns: ["scope", "kind", "status", "updatedAt", "id"] },
  { name: "Media_scope_createdAt_id_idx", table: "Media", columns: ["scope", "createdAt", "id"] },
  { name: "DocumentFile_scope_createdAt_id_idx", table: "DocumentFile", columns: ["scope", "createdAt", "id"] },
  { name: "Content_scope_status_publishedAt_id_idx", table: "Content", columns: ["scope", "status", "publishedAt", "id"] },
  { name: "Content_scope_kind_status_publishedAt_id_idx", table: "Content", columns: ["scope", "kind", "status", "publishedAt", "id"] },
] as const;
const metadataSchema = z.object({
  postgresVersion: z.literal(true), utf8: z.literal(true), searchColumn: z.literal(true), normalized: z.string().max(200),
}).strict();
const appliedSchema = z.array(z.object({ name: migrationSchema.shape.name, checksum: migrationSchema.shape.checksum, finished: z.literal(true) }).strict()).min(1).max(100);
const indexSchema = z.array(z.object({ name: z.string(), table: z.string(), columns: z.array(z.string()), usable: z.literal(true) }).strict()).length(requiredIndexes.length);
const synthetic = "Iİı ÇĞÖŞÜ İstanbul Beşiktaş başkanlığı";

// Local operator prerequisite only; fixed catalog queries do not read personal/content payloads.
export async function checkDatabaseSchema(db: PrismaClient, expectedInput: unknown = migrationInventory()) {
  const expected = expectedSchema.parse(expectedInput);
  await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
    const metadata = z.array(metadataSchema).length(1).parse(await tx.$queryRaw`
      SELECT (current_setting('server_version_num')::integer >= 180000 AND current_setting('server_version_num')::integer < 190000) AS "postgresVersion",
        (current_setting('server_encoding') = 'UTF8') AS utf8,
        EXISTS (SELECT 1 FROM pg_attribute attribute JOIN pg_class relation ON relation.oid=attribute.attrelid
          JOIN pg_namespace namespace ON namespace.oid=relation.relnamespace JOIN pg_type type ON type.oid=attribute.atttypid
          JOIN pg_attrdef definition ON definition.adrelid=relation.oid AND definition.adnum=attribute.attnum
          WHERE namespace.nspname='public' AND relation.relname='Content' AND attribute.attname='searchText'
            AND type.typname='text' AND attribute.attnotnull AND NOT attribute.attisdropped
            AND pg_get_expr(definition.adbin,definition.adrelid) = '''''::text') AS "searchColumn",
        regexp_replace(lower(regexp_replace(normalize(translate(${synthetic}, 'Iİı','iii'), NFD), U&'[\\0300-\\036f]','','g') COLLATE "C"), '\\mbaskanligi\\M','baskanlik','g') AS normalized
    `);
    if (metadata[0].normalized !== normalizeSearch(synthetic)) throw new Error("Search normalization mismatch");
    const applied = appliedSchema.parse(await tx.$queryRaw`
      SELECT migration_name AS name, checksum, (finished_at IS NOT NULL) AS finished
      FROM public."_prisma_migrations" WHERE rolled_back_at IS NULL ORDER BY migration_name LIMIT 101
    `);
    if (applied.length !== expected.length || applied.some((row, index) => row.name !== expected[index].name || row.checksum !== expected[index].checksum)) throw new Error("Migration history mismatch");
    const indexes = indexSchema.parse(await tx.$queryRaw`
      SELECT index_relation.relname::text AS name, table_relation.relname::text AS "table",
        ARRAY(SELECT attribute.attname::text FROM unnest(index.indkey::smallint[]) WITH ORDINALITY AS key(attnum, position)
          JOIN pg_attribute attribute ON attribute.attrelid=index.indrelid AND attribute.attnum=key.attnum ORDER BY key.position) AS columns,
        (index.indisvalid AND index.indisready AND index.indislive AND NOT index.indisunique AND index.indpred IS NULL AND index.indexprs IS NULL
          AND index.indnatts=index.indnkeyatts AND method.amname='btree'
          AND NOT EXISTS (SELECT 1 FROM unnest(index.indoption::smallint[]) AS option(value) WHERE value <> 0)) AS usable
      FROM pg_index index JOIN pg_class index_relation ON index_relation.oid=index.indexrelid
        JOIN pg_class table_relation ON table_relation.oid=index.indrelid JOIN pg_namespace namespace ON namespace.oid=table_relation.relnamespace
        JOIN pg_am method ON method.oid=index_relation.relam
      WHERE namespace.nspname='public' AND index_relation.relname IN (
        'Content_scope_updatedAt_id_idx','Content_scope_kind_status_updatedAt_id_idx','Media_scope_createdAt_id_idx',
        'DocumentFile_scope_createdAt_id_idx','Content_scope_status_publishedAt_id_idx','Content_scope_kind_status_publishedAt_id_idx')
    `);
    for (const required of requiredIndexes) {
      const found = indexes.find(item => item.name === required.name);
      if (!found || found.table !== required.table || found.columns.length !== required.columns.length || found.columns.some((column, index) => column !== required.columns[index])) throw new Error("Index definition mismatch");
    }
  }, { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 15000 });
  return { migrationHistory: true, pagingIndexes: true, searchColumn: true, utf8Normalization: true } as const;
}

