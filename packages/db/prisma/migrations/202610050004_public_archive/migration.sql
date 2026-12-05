-- No source content is deleted. Derived search text contains visible text only.
ALTER TABLE "Content" ADD COLUMN "searchText" TEXT NOT NULL DEFAULT '';
UPDATE "Content" SET "searchText" = regexp_replace(
 lower(regexp_replace(normalize(translate(concat_ws(' ', "title", "payload"->>'summary', "payload"->>'category',
   (SELECT string_agg(item, ' ') FROM jsonb_array_elements_text(
     CASE WHEN jsonb_typeof("payload"->'body') = 'array' THEN "payload"->'body' ELSE '[]'::jsonb END
   ) AS paragraphs(item))), 'Iİı', 'iii'), NFD), U&'[\0300-\036f]', '', 'g') COLLATE "C"),
 '\mbaskanligi\M', 'baskanlik', 'g')
WHERE "kind" IN ('NEWS', 'AGENDA', 'POLICY', 'PERSON');
CREATE INDEX "Content_scope_status_publishedAt_id_idx" ON "Content"("scope", "status", "publishedAt", "id");
CREATE INDEX "Content_scope_kind_status_publishedAt_id_idx" ON "Content"("scope", "kind", "status", "publishedAt", "id");
