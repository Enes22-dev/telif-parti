-- Only a separately provisioned INSERT-only database role may submit applications.
CREATE POLICY participation_intake_insert ON "ParticipationRecord" FOR INSERT WITH CHECK (current_user='cem_intake' AND kind IN ('member','volunteer'));

CREATE TABLE "FormDeliveryJob" (id text PRIMARY KEY REFERENCES "ParticipationRecord"(id) ON DELETE CASCADE ON UPDATE CASCADE, kind text NOT NULL CHECK(kind IN ('member','volunteer')), state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent')), attempts integer NOT NULL DEFAULT 0, "lastAttemptAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX "FormDeliveryJob_state_createdAt_idx" ON "FormDeliveryJob" (state,"createdAt");
ALTER TABLE "FormDeliveryJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FormDeliveryJob" FORCE ROW LEVEL SECURITY;
CREATE POLICY form_job_intake ON "FormDeliveryJob" FOR ALL USING(current_user='cem_intake') WITH CHECK(current_user='cem_intake');
