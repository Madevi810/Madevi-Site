ALTER TABLE madevi_moderation_events
  ADD COLUMN k3_approved_revision integer,
  ADD CONSTRAINT madevi_moderation_k3_status CHECK (k3_approved_revision IS NULL OR to_status='approved'),
  ADD CONSTRAINT madevi_moderation_k3_revision FOREIGN KEY(content_id,k3_approved_revision)
    REFERENCES madevi_content_revisions(content_id,revision);

CREATE INDEX madevi_moderation_k3_lookup ON madevi_moderation_events(content_id,k3_approved_revision)
  WHERE k3_approved_revision IS NOT NULL;
