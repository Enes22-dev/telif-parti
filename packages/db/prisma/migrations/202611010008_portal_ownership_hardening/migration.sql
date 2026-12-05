-- Additive security correction: an ADMIN account on the author portal has only author ownership.
-- Applied migrations remain immutable; no content, account or history is deleted here.
CREATE OR REPLACE FUNCTION cem_panel_session_allowed(target_scope text, permission_name text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (
  SELECT 1 FROM "AdminSession" s JOIN "AdminAccount" a ON a.id=s."accountId"
  JOIN "AdminGrant" g ON g."accountId"=a.id
  WHERE s."tokenHash"=current_setting('cem.session_hash',true)
   AND s.portal='management' AND coalesce(nullif(current_setting('cem.portal',true),''),'management')='management'
   AND s."revokedAt" IS NULL AND s."expiresAt">CURRENT_TIMESTAMP
   AND s."secondFactorAt" IS NOT NULL AND s."secondFactorAt"<=CURRENT_TIMESTAMP
   AND s."lastSeenAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt">CURRENT_TIMESTAMP-interval '30 minutes'
   AND a.role='ADMIN' AND a."disabledAt" IS NULL AND a."verifiedAt" IS NOT NULL
   AND a."totpConfirmedAt" IS NOT NULL AND a."totpSecretEncrypted" IS NOT NULL
   AND g.scope=target_scope AND g.permission::text=permission_name
 );
$$;
CREATE OR REPLACE FUNCTION cem_editor_allowed(owner_id text,permission_name text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (
  SELECT 1 FROM "AdminSession" s JOIN "AdminAccount" a ON a.id=s."accountId"
  JOIN "AdminGrant" g ON g."accountId"=a.id
  WHERE s."tokenHash"=current_setting('cem.session_hash',true)
   AND s.portal=coalesce(nullif(current_setting('cem.portal',true),''),'management')
   AND ((s.portal='management' AND a.role='ADMIN')
    OR (s.portal='moderator' AND a.role IN ('MODERATOR','ADMIN'))
    OR (s.portal='author' AND a.role IN ('AUTHOR','ADMIN') AND a.id=owner_id))
   AND s."revokedAt" IS NULL AND s."expiresAt">CURRENT_TIMESTAMP
   AND s."secondFactorAt" IS NOT NULL AND s."secondFactorAt"<=CURRENT_TIMESTAMP
   AND s."lastSeenAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt">CURRENT_TIMESTAMP-interval '30 minutes'
   AND a."disabledAt" IS NULL AND a."verifiedAt" IS NOT NULL AND a."totpConfirmedAt" IS NOT NULL
   AND a."totpSecretEncrypted" IS NOT NULL AND g.scope='central' AND g.permission::text=permission_name
 );
$$;
