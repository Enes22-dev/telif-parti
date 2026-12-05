-- INSERT ... RETURNING requires a matching SELECT policy for the owner's immutable story revision.
DROP POLICY revision_read ON "SiteRevision";
CREATE POLICY revision_read ON "SiteRevision" FOR SELECT USING((cem_panel_session_allowed('central','READ') AND cem_panel_session_allowed('central','PUBLISH')) OR EXISTS(SELECT 1 FROM "EditorialStory" e WHERE "SiteRevision".scope='story:'||e.id AND cem_editor_allowed(e."authorId",'READ')));
