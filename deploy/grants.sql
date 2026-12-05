-- Applied by migration owner after successful migrations, never by runtime.
-- Keep broad grants and subsequent protection revocations atomic.
BEGIN;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cem_runtime;
REVOKE ALL ON TABLE "_prisma_migrations" FROM cem_runtime;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "AuditEvent" FROM cem_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO cem_runtime;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "SiteRevision" FROM cem_runtime;
REVOKE INSERT,DELETE,UPDATE ON TABLE "AdminAccount" FROM cem_runtime;
GRANT UPDATE("passwordHash","verifiedAt","totpSecretEncrypted","totpConfirmedAt","disabledAt","lastTotpStep") ON "AdminAccount" TO cem_runtime;
REVOKE INSERT,UPDATE,DELETE ON TABLE "AdminGrant" FROM cem_runtime;
COMMIT;
