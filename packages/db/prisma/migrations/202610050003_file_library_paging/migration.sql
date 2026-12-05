-- Non-destructive indexes for scoped, bounded file-library keyset queries.
CREATE INDEX "Media_scope_createdAt_id_idx" ON "Media"("scope", "createdAt", "id");
CREATE INDEX "DocumentFile_scope_createdAt_id_idx" ON "DocumentFile"("scope", "createdAt", "id");
