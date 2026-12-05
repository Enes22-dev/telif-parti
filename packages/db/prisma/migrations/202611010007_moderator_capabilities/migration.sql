-- Additive: moderator-portal sessions may update central site settings (the application limits them to the
-- Anasayfa/Parti/Deneme Kadro parts), write/read central revisions for rollback, and mark author story requests
-- APPLIED. Requires a live, second-factor-verified moderator-portal session with central WRITE+PUBLISH grants.
CREATE FUNCTION cem_moderator_session() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM "AdminSession" s JOIN "AdminAccount" a ON a.id=s."accountId"
  WHERE s."tokenHash"=current_setting('cem.session_hash',true) AND s.portal='moderator'
   AND coalesce(nullif(current_setting('cem.portal',true),''),'management')='moderator'
   AND a.role IN ('MODERATOR','ADMIN') AND s."revokedAt" IS NULL AND s."expiresAt">CURRENT_TIMESTAMP
   AND s."secondFactorAt" IS NOT NULL AND s."secondFactorAt"<=CURRENT_TIMESTAMP
   AND s."lastSeenAt"<=CURRENT_TIMESTAMP AND s."lastSeenAt">CURRENT_TIMESTAMP-interval '30 minutes'
   AND a."disabledAt" IS NULL AND a."verifiedAt" IS NOT NULL AND a."totpConfirmedAt" IS NOT NULL AND a."totpSecretEncrypted" IS NOT NULL
   AND EXISTS(SELECT 1 FROM "AdminGrant" g WHERE g."accountId"=a.id AND g.scope='central' AND g.permission::text='WRITE')
   AND EXISTS(SELECT 1 FROM "AdminGrant" g WHERE g."accountId"=a.id AND g.scope='central' AND g.permission::text='PUBLISH'));
$$;
CREATE POLICY settings_moderator_update ON "SiteSettings" FOR UPDATE USING(scope='central' AND cem_moderator_session()) WITH CHECK(scope='central' AND cem_moderator_session());
CREATE POLICY revision_moderator_read ON "SiteRevision" FOR SELECT USING(scope='central' AND cem_moderator_session());
CREATE POLICY revision_moderator_insert ON "SiteRevision" FOR INSERT WITH CHECK(scope='central' AND cem_moderator_session());
DROP POLICY publication_story_update ON "PublicationRequest";
CREATE POLICY publication_story_update ON "PublicationRequest" FOR UPDATE USING(scope LIKE 'story:%' AND state='PENDING' AND EXISTS(SELECT 1 FROM "EditorialStory" e WHERE 'story:'||e.id="PublicationRequest".scope AND cem_editor_allowed(e."authorId",'WRITE'))) WITH CHECK(scope LIKE 'story:%' AND ((state='SUPERSEDED' AND "approvedBy" IS NULL) OR (state='APPLIED' AND (cem_panel_session_allowed('central','PUBLISH') OR cem_moderator_session()))) AND EXISTS(SELECT 1 FROM "EditorialStory" e WHERE 'story:'||e.id="PublicationRequest".scope AND cem_editor_allowed(e."authorId",'WRITE')));
