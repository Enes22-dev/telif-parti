-- Public settings contain no membership/application records. All writes require
-- a verified, second-factor session and both WRITE and PUBLISH grants.
CREATE FUNCTION cem_panel_session_allowed(target_scope text, permission_name text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (
  SELECT 1 FROM "AdminSession" s
  JOIN "AdminAccount" a ON a.id=s."accountId"
  JOIN "AdminGrant" g ON g."accountId"=a.id
  WHERE s."tokenHash"=current_setting('cem.session_hash',true)
   AND s."revokedAt" IS NULL AND s."expiresAt">CURRENT_TIMESTAMP
   AND s."secondFactorAt" IS NOT NULL AND s."secondFactorAt"<=CURRENT_TIMESTAMP
   AND s."lastSeenAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt">CURRENT_TIMESTAMP-interval '30 minutes'
   AND a."disabledAt" IS NULL AND a."verifiedAt" IS NOT NULL
   AND a."totpConfirmedAt" IS NOT NULL AND a."totpSecretEncrypted" IS NOT NULL
   AND g.scope=target_scope AND g.permission::text=permission_name
 );
$$;
ALTER TABLE "SiteSettings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SiteSettings" FORCE ROW LEVEL SECURITY;
CREATE POLICY settings_public_read ON "SiteSettings" FOR SELECT USING (true);
CREATE POLICY settings_authorized_insert ON "SiteSettings" FOR INSERT WITH CHECK
 (cem_panel_session_allowed(scope,'WRITE') AND cem_panel_session_allowed(scope,'PUBLISH'));
CREATE POLICY settings_authorized_update ON "SiteSettings" FOR UPDATE USING
 (cem_panel_session_allowed(scope,'WRITE') AND cem_panel_session_allowed(scope,'PUBLISH'))
 WITH CHECK (cem_panel_session_allowed(scope,'WRITE') AND cem_panel_session_allowed(scope,'PUBLISH'));

-- Private participation records are deliberately separate from public CMS JSON.
CREATE TABLE "ParticipationRecord" (
 id text PRIMARY KEY,
 kind text NOT NULL CHECK (kind IN ('member','volunteer')),
 "payloadEncrypted" text NOT NULL,
 "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ParticipationRecord_kind_createdAt_id_idx" ON "ParticipationRecord"(kind,"createdAt" DESC,id DESC);
ALTER TABLE "ParticipationRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ParticipationRecord" FORCE ROW LEVEL SECURITY;
CREATE POLICY participation_authorized_read ON "ParticipationRecord" FOR SELECT USING
 (cem_panel_session_allowed('central','READ'));
-- No runtime INSERT/UPDATE/DELETE policy: public application intake is not enabled.
