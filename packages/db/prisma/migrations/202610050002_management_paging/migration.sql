-- Non-destructive indexes for bounded management keyset queries.
CREATE INDEX "Content_scope_updatedAt_id_idx" ON "Content"("scope", "updatedAt", "id");
CREATE INDEX "Content_scope_kind_status_updatedAt_id_idx" ON "Content"("scope", "kind", "status", "updatedAt", "id");
