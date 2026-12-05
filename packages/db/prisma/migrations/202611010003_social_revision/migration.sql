-- Revisions never repeat after removal/recreation, preventing stale tabs from targeting a new connection.
CREATE SEQUENCE cem_social_revision AS integer START WITH 1073741824 MINVALUE 1073741824 MAXVALUE 2147483647 NO CYCLE;
SELECT setval('cem_social_revision',GREATEST(1073741824,COALESCE((SELECT MAX(revision) FROM "SocialConnection"),0)),true);
ALTER TABLE "SocialConnection" ALTER COLUMN revision SET DEFAULT nextval('cem_social_revision');
GRANT USAGE,SELECT ON SEQUENCE cem_social_revision TO cem_runtime;
