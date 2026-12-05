-- Only executed in the isolated rehearsal database, never the production service.
BEGIN;
UPDATE "AdminSession" SET "revokedAt" = CURRENT_TIMESTAMP WHERE "revokedAt" IS NULL;
UPDATE "AdminToken" SET "consumedAt" = CURRENT_TIMESTAMP, "secretEncrypted" = NULL WHERE "consumedAt" IS NULL;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "AdminSession" WHERE "revokedAt" IS NULL)
     OR EXISTS (SELECT 1 FROM "AdminToken" WHERE "consumedAt" IS NULL) THEN
    RAISE EXCEPTION 'Rehearsal access invalidation failed';
  END IF;
END $$;
COMMIT;
-- UUID/byte/hash only; no emails, passwords, content or TOTP values are exported.
SELECT json_build_object(
  'media', COALESCE((SELECT json_agg(rows) FROM (SELECT id, bytes, sha256 FROM "Media" LIMIT 164001) rows), '[]'::json),
  'documents', COALESCE((SELECT json_agg(rows) FROM (SELECT id, bytes, sha256 FROM "DocumentFile" LIMIT 1001) rows), '[]'::json)
);
