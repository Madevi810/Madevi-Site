CREATE TABLE madevi_school_progress (
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  content_id uuid NOT NULL,
  revision integer NOT NULL,
  best_score integer NOT NULL CHECK (best_score BETWEEN 0 AND 5),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id, content_id, revision),
  FOREIGN KEY(content_id, revision) REFERENCES madevi_content_revisions(content_id, revision)
);
