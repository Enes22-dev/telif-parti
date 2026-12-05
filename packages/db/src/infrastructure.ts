import { decryptSecret, encryptSecret, newToken, tokenDigest, type RateLimiter } from "@cem/auth";
import { proxySourceKey } from "@cem/auth/proxy";
import type { PrismaClient } from "../generated/client";
import { z } from "zod";

const permissionResult = z.object({
  runtimeRole: z.literal(true), schemaAccess: z.literal(true), tableAccess: z.literal(true),
  auditProtection: z.literal(true), migrationProtection: z.literal(true), postgresVersion: z.literal(true),
}).strict();

// Operator-only: this is a prerequisite check, not an account/login or full security audit.
export async function checkAdministratorInfrastructure(db: PrismaClient, limiter: RateLimiter, totpKey: string, proxyKey: string) {
  if (totpKey === proxyKey) throw new Error("Deployment keys must be separate");
  const syntheticSecret = "A".repeat(32), identity = "system:infrastructure-check";
  if (decryptSecret(encryptSecret(syntheticSecret, totpKey, identity), totpKey, identity) !== syntheticSecret) throw new Error("Encryption unavailable");
  proxySourceKey(new Headers({"x-cem-proxy-key": proxyKey, "x-cem-client-ip": "127.0.0.1"}), proxyKey);
  const permissions = await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
    // Fixed catalog metadata only. No account/content rows or secrets are selected.
    // Comma-separated has_table_privilege is ANY: required privileges are separate AND checks.
    return tx.$queryRaw<unknown[]>`
      WITH required_tables AS (
        SELECT to_regclass(format('public.%I', table_name)) AS table_oid
        FROM unnest(ARRAY['Content','Province','District','SiteSettings','Media','DocumentFile',
                          'AdminAccount','AdminSession','AdminGrant','AdminToken']) AS required(table_name)
      ), protected_tables AS (
        SELECT to_regclass('public."AuditEvent"') AS audit_oid,
               to_regclass('public."_prisma_migrations"') AS migration_oid
      )
      SELECT
        (current_user = 'cem_runtime' AND EXISTS (
          SELECT 1 FROM pg_roles WHERE rolname = current_user AND rolcanlogin
            AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AND NOT rolbypassrls
        ) AND NOT EXISTS (
          SELECT 1 FROM pg_roles WHERE rolname <> current_user AND pg_has_role(current_user, oid, 'MEMBER')
        )) AS "runtimeRole",
        (current_database() = 'cem' AND has_database_privilege(current_database(), 'CONNECT')
          AND NOT has_database_privilege(current_database(), 'CREATE')
          AND has_schema_privilege('public', 'USAGE') AND NOT has_schema_privilege('public', 'CREATE')) AS "schemaAccess",
        (SELECT bool_and(table_oid IS NOT NULL AND COALESCE(
          has_table_privilege(table_oid, 'SELECT') AND has_table_privilege(table_oid, 'INSERT')
          AND has_table_privilege(table_oid, 'UPDATE') AND has_table_privilege(table_oid, 'DELETE')
          AND NOT has_table_privilege(table_oid, 'TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
          AND NOT has_any_column_privilege(table_oid, 'REFERENCES')
          AND NOT has_table_privilege(table_oid, 'SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE WITH GRANT OPTION, DELETE WITH GRANT OPTION')
          AND NOT has_any_column_privilege(table_oid, 'SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION, UPDATE WITH GRANT OPTION'), false))
          FROM required_tables) AS "tableAccess",
        (audit_oid IS NOT NULL AND COALESCE(
          has_table_privilege(audit_oid, 'SELECT') AND has_table_privilege(audit_oid, 'INSERT')
          AND NOT has_table_privilege(audit_oid, 'UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN, SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION')
          AND NOT has_any_column_privilege(audit_oid, 'UPDATE, REFERENCES, SELECT WITH GRANT OPTION, INSERT WITH GRANT OPTION'), false)) AS "auditProtection",
        (migration_oid IS NOT NULL AND COALESCE(
          NOT has_table_privilege(migration_oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
          AND NOT has_any_column_privilege(migration_oid, 'SELECT, INSERT, UPDATE, REFERENCES'), false)) AS "migrationProtection",
        (current_setting('server_version_num')::integer >= 180000
          AND current_setting('server_version_num')::integer < 190000) AS "postgresVersion"
      FROM protected_tables
    `;
  }, { maxWait: 5000, timeout: 10000 });
  z.array(permissionResult).length(1).parse(permissions);
  const key = `setup:token:${tokenDigest(newToken())}`;
  if (await limiter.consume(key, 1, 10) !== true || await limiter.consume(key, 1, 10) !== false) throw new Error("Rate policy unavailable");
  return { databasePermissions: true, encryptionKeyUsable: true, proxyKeyUsable: true, redisRateLimit: true } as const;
}
