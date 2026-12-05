CREATE TYPE "PanelRole" AS ENUM ('ADMIN','MODERATOR','AUTHOR');
ALTER TABLE "AdminAccount" ADD COLUMN role "PanelRole" NOT NULL DEFAULT 'ADMIN';
ALTER TABLE "AdminSession" ADD COLUMN portal text NOT NULL DEFAULT 'management' CHECK(portal IN('management','moderator','author')),ADD COLUMN "stepUpAt" timestamp(3),ADD COLUMN "sourceHash" text,ADD COLUMN "deviceHash" text,ADD COLUMN "sourceAddressEncrypted" text;
-- Public settings contain no membership/application records. All writes require
-- a verified, second-factor session and both WRITE and PUBLISH grants.
CREATE OR REPLACE FUNCTION cem_panel_session_allowed(target_scope text, permission_name text)
RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS (
  SELECT 1 FROM "AdminSession" s
  JOIN "AdminAccount" a ON a.id=s."accountId"
  JOIN "AdminGrant" g ON g."accountId"=a.id
  WHERE s."tokenHash"=current_setting('cem.session_hash',true)
   AND s."revokedAt" IS NULL AND s."expiresAt">CURRENT_TIMESTAMP
   AND s."secondFactorAt" IS NOT NULL AND s."secondFactorAt"<=CURRENT_TIMESTAMP
   AND s."lastSeenAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt">CURRENT_TIMESTAMP-interval '30 minutes'
   AND a.role='ADMIN' AND a."disabledAt" IS NULL AND a."verifiedAt" IS NOT NULL
   AND a."totpConfirmedAt" IS NOT NULL AND a."totpSecretEncrypted" IS NOT NULL
   AND g.scope=target_scope AND g.permission::text=permission_name
 );
$$;

CREATE TABLE "EditorialStory"(id text PRIMARY KEY,"authorId" text NOT NULL,kind text NOT NULL CHECK(kind IN('haber','makale','gundem','faaliyet')),slug text NOT NULL,payload jsonb NOT NULL,published boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1,"deletedAt" timestamp(3),"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(kind,slug));
CREATE INDEX "EditorialStory_authorId_updatedAt_idx" ON "EditorialStory"("authorId","updatedAt");
-- Non-destructive copy: all original SiteSettings payloads and drafts remain untouched.
INSERT INTO "EditorialStory"(id,"authorId",kind,slug,payload,published) SELECT item->>'id','system:legacy',item->>'kind',item->>'slug',item,coalesce((item->>'published')::boolean,false) FROM "SiteSettings",jsonb_array_elements(coalesce(payload->'workspace'->'stories','[]'::jsonb)) item WHERE scope='central';
CREATE FUNCTION cem_editor_allowed(owner_id text,permission_name text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM "AdminSession" s JOIN "AdminAccount" a ON a.id=s."accountId" JOIN "AdminGrant" g ON g."accountId"=a.id WHERE s."tokenHash"=current_setting('cem.session_hash',true) AND s.portal=coalesce(nullif(current_setting('cem.portal',true),''),'management') AND (a.role='ADMIN' OR(a.role='AUTHOR' AND s.portal='author') OR(a.role='MODERATOR' AND s.portal='moderator')) AND(a.role IN('ADMIN','MODERATOR') OR a.id=owner_id) AND s."revokedAt" IS NULL AND s."expiresAt">CURRENT_TIMESTAMP AND s."secondFactorAt" IS NOT NULL AND s."secondFactorAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt">CURRENT_TIMESTAMP-interval '30 minutes' AND a."disabledAt" IS NULL AND a."verifiedAt" IS NOT NULL AND a."totpConfirmedAt" IS NOT NULL AND a."totpSecretEncrypted" IS NOT NULL AND g.scope='central' AND g.permission::text=permission_name);
$$;
ALTER TABLE "EditorialStory" ENABLE ROW LEVEL SECURITY;ALTER TABLE "EditorialStory" FORCE ROW LEVEL SECURITY;
CREATE POLICY editorial_public_read ON "EditorialStory" FOR SELECT USING("deletedAt" IS NULL AND published AND(payload->>'date')::timestamptz<=CURRENT_TIMESTAMP);
CREATE POLICY editorial_private_read ON "EditorialStory" FOR SELECT USING(cem_editor_allowed("authorId",'READ'));
CREATE POLICY editorial_insert ON "EditorialStory" FOR INSERT WITH CHECK(cem_editor_allowed("authorId",'WRITE') AND(NOT published OR cem_editor_allowed("authorId",'PUBLISH')));
CREATE POLICY editorial_update ON "EditorialStory" FOR UPDATE USING(cem_editor_allowed("authorId",'WRITE') AND cem_editor_allowed("authorId",'PUBLISH')) WITH CHECK(cem_editor_allowed("authorId",'WRITE') AND cem_editor_allowed("authorId",'PUBLISH'));
CREATE TABLE "PanelAccessPolicy"(id text PRIMARY KEY CHECK(id='panel'),enabled boolean NOT NULL DEFAULT false,entries jsonb NOT NULL DEFAULT '[]',version integer NOT NULL DEFAULT 1,"updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO "PanelAccessPolicy"(id) VALUES('panel');
ALTER TABLE "PanelAccessPolicy" ENABLE ROW LEVEL SECURITY;ALTER TABLE "PanelAccessPolicy" FORCE ROW LEVEL SECURITY;
CREATE POLICY panel_policy_read ON "PanelAccessPolicy" FOR SELECT USING(true);
CREATE POLICY panel_policy_write ON "PanelAccessPolicy" FOR UPDATE USING(cem_panel_session_allowed('central','WRITE') AND cem_panel_session_allowed('central','PUBLISH')) WITH CHECK(cem_panel_session_allowed('central','WRITE') AND cem_panel_session_allowed('central','PUBLISH'));

CREATE TABLE "SiteRevision"(id text PRIMARY KEY,scope text NOT NULL,version integer NOT NULL,payload jsonb NOT NULL,sha256 text NOT NULL,"actorId" text NOT NULL,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(scope,version));
CREATE TABLE "PublicationRequest"(id text PRIMARY KEY,scope text NOT NULL,"expectedVersion" integer NOT NULL,payload jsonb NOT NULL,sha256 text NOT NULL,"createdBy" text NOT NULL,state text NOT NULL DEFAULT 'PENDING',"approvedBy" text,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"expiresAt" timestamp(3) NOT NULL);
CREATE TABLE "PanelNotice"(id text PRIMARY KEY,"accountId" text NOT NULL,kind text NOT NULL,text text NOT NULL,dedup text NOT NULL UNIQUE,"deliveredAt" timestamp(3),"nextAttemptAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,attempts integer NOT NULL DEFAULT 0,"createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE "AuditEvent" ADD COLUMN "sourceHash" text,ADD COLUMN "sourceAddressEncrypted" text;
CREATE FUNCTION cem_audit_source() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."sourceHash" IS NULL THEN SELECT "sourceHash" INTO NEW."sourceHash" FROM "AdminSession" WHERE "tokenHash"=current_setting('cem.session_hash',true); END IF; IF NEW."sourceAddressEncrypted" IS NULL THEN SELECT "sourceAddressEncrypted" INTO NEW."sourceAddressEncrypted" FROM "AdminSession" WHERE "tokenHash"=current_setting('cem.session_hash',true); END IF; RETURN NEW;END;$$;
CREATE TRIGGER audit_source BEFORE INSERT ON "AuditEvent" FOR EACH ROW EXECUTE FUNCTION cem_audit_source();
ALTER TABLE "SiteRevision" ENABLE ROW LEVEL SECURITY;ALTER TABLE "SiteRevision" FORCE ROW LEVEL SECURITY;
CREATE POLICY revision_read ON "SiteRevision" FOR SELECT USING(cem_panel_session_allowed('central','READ') AND cem_panel_session_allowed('central','PUBLISH'));
CREATE POLICY revision_insert ON "SiteRevision" FOR INSERT WITH CHECK((cem_panel_session_allowed('central','WRITE') AND cem_panel_session_allowed('central','PUBLISH')) OR EXISTS(SELECT 1 FROM "EditorialStory" e WHERE e.id=substring(scope from 7) AND cem_editor_allowed(e."authorId",'WRITE')));
ALTER TABLE "PublicationRequest" ENABLE ROW LEVEL SECURITY;ALTER TABLE "PublicationRequest" FORCE ROW LEVEL SECURITY;
CREATE POLICY publication_admin ON "PublicationRequest" FOR ALL USING(cem_panel_session_allowed(scope,'WRITE') AND cem_panel_session_allowed(scope,'PUBLISH')) WITH CHECK(cem_panel_session_allowed(scope,'WRITE') AND cem_panel_session_allowed(scope,'PUBLISH'));

-- Invalidate pre-migration editor versions without changing any content payload.
UPDATE "SiteSettings" SET version=version+1 WHERE scope='central' AND payload->'workspace' IS NOT NULL;
