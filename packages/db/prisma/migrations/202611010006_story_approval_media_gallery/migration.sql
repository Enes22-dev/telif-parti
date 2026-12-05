-- Additive only: no existing row or column is removed.
-- 1) Who/where: source address of the acting admin session is copied (already encrypted) onto
--    revisions and publication requests, like AuditEvent's existing trigger does.
ALTER TABLE "SiteRevision" ADD COLUMN "sourceAddressEncrypted" text;
ALTER TABLE "PublicationRequest" ADD COLUMN "sourceAddressEncrypted" text;
CREATE FUNCTION cem_row_source() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."sourceAddressEncrypted" IS NULL THEN SELECT "sourceAddressEncrypted" INTO NEW."sourceAddressEncrypted" FROM "AdminSession" WHERE "tokenHash"=current_setting('cem.session_hash',true); END IF; RETURN NEW; END;$$;
CREATE TRIGGER revision_source BEFORE INSERT ON "SiteRevision" FOR EACH ROW EXECUTE FUNCTION cem_row_source();
CREATE TRIGGER publication_source BEFORE INSERT ON "PublicationRequest" FOR EACH ROW EXECUTE FUNCTION cem_row_source();
-- 2) Author/moderator publish requests for stories. Editors may create and supersede requests for
--    stories they may edit; only an ADMIN session may mark a request APPLIED.
CREATE POLICY publication_story_read ON "PublicationRequest" FOR SELECT USING(scope LIKE 'story:%' AND EXISTS(SELECT 1 FROM "EditorialStory" e WHERE 'story:'||e.id="PublicationRequest".scope AND cem_editor_allowed(e."authorId",'READ')));
CREATE POLICY publication_story_insert ON "PublicationRequest" FOR INSERT WITH CHECK(scope LIKE 'story:%' AND state='PENDING' AND "approvedBy" IS NULL AND EXISTS(SELECT 1 FROM "EditorialStory" e WHERE 'story:'||e.id="PublicationRequest".scope AND cem_editor_allowed(e."authorId",'WRITE')));
CREATE POLICY publication_story_update ON "PublicationRequest" FOR UPDATE USING(scope LIKE 'story:%' AND state='PENDING' AND EXISTS(SELECT 1 FROM "EditorialStory" e WHERE 'story:'||e.id="PublicationRequest".scope AND cem_editor_allowed(e."authorId",'WRITE'))) WITH CHECK(scope LIKE 'story:%' AND ((state='SUPERSEDED' AND "approvedBy" IS NULL) OR (state='APPLIED' AND cem_panel_session_allowed('central','PUBLISH'))) AND EXISTS(SELECT 1 FROM "EditorialStory" e WHERE 'story:'||e.id="PublicationRequest".scope AND cem_editor_allowed(e."authorId",'WRITE')));
-- 3) Media gallery metadata. Gallery media is public by explicit admin choice.
ALTER TABLE "Media" ADD COLUMN title text CHECK(title IS NULL OR char_length(title)<=160);
ALTER TABLE "Media" ADD COLUMN gallery boolean NOT NULL DEFAULT false;
CREATE INDEX "Media_scope_gallery_idx" ON "Media"(scope,gallery);
