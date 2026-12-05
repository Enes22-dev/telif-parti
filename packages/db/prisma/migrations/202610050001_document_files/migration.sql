CREATE TYPE "DocumentFileState" AS ENUM ('PENDING', 'REJECTED');
CREATE TABLE "DocumentFile" (
  "id" TEXT NOT NULL,
  "scope" TEXT NOT NULL DEFAULT 'central',
  "bytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "state" "DocumentFileState" NOT NULL DEFAULT 'PENDING',
  "uploadedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentFile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DocumentFile_scope_check" CHECK ("scope" = 'central'),
  CONSTRAINT "DocumentFile_bytes_check" CHECK ("bytes" > 0 AND "bytes" <= 16777216),
  CONSTRAINT "DocumentFile_sha256_check" CHECK ("sha256" ~ '^[a-f0-9]{64}$')
);
CREATE INDEX "DocumentFile_scope_createdAt_idx" ON "DocumentFile"("scope", "createdAt");
