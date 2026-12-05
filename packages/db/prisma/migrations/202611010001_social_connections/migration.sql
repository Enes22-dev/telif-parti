CREATE TABLE "SocialConnection" (platform text PRIMARY KEY CHECK(platform IN ('instagram','facebook','twitter','youtube')), account text NOT NULL, "apiVersion" text, login text, "tokenEncrypted" text NOT NULL, enabled boolean NOT NULL DEFAULT true, revision integer NOT NULL DEFAULT 1, posts jsonb NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'not-tested', "checkedAt" timestamptz, "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE "SocialConnection" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SocialConnection" FORCE ROW LEVEL SECURITY;
CREATE POLICY social_admin_read ON "SocialConnection" FOR SELECT USING(cem_panel_session_allowed('central','READ') AND cem_panel_session_allowed('central','PUBLISH'));
CREATE POLICY social_admin_write ON "SocialConnection" FOR ALL USING(cem_panel_session_allowed('central','WRITE') AND cem_panel_session_allowed('central','PUBLISH')) WITH CHECK(cem_panel_session_allowed('central','WRITE') AND cem_panel_session_allowed('central','PUBLISH'));
DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='cem_social_worker') THEN CREATE ROLE cem_social_worker LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION; END IF; END $$;
GRANT USAGE ON SCHEMA public TO cem_social_worker;
GRANT SELECT ON "SocialConnection" TO cem_social_worker;
GRANT UPDATE(posts,status,"checkedAt") ON "SocialConnection" TO cem_social_worker;
CREATE POLICY social_worker_read ON "SocialConnection" FOR SELECT USING(current_user='cem_social_worker');
CREATE POLICY social_worker_update ON "SocialConnection" FOR UPDATE USING(current_user='cem_social_worker') WITH CHECK(current_user='cem_social_worker');

ALTER TABLE "Media" ADD COLUMN kind text NOT NULL DEFAULT 'image' CHECK(kind IN ('image','video')), ADD COLUMN duration double precision;
