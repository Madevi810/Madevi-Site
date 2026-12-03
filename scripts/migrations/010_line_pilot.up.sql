CREATE TABLE madevi_line_members (
  user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  handle text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 80),
  bio text NOT NULL DEFAULT '' CHECK (length(bio) <= 500),
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','friends','pilot'))
);
CREATE TABLE madevi_line_relationships (
  first_user text NOT NULL REFERENCES madevi_line_members(user_id) ON DELETE CASCADE,
  second_user text NOT NULL REFERENCES madevi_line_members(user_id) ON DELETE CASCADE,
  requested_by text,
  friends boolean NOT NULL DEFAULT false,
  first_blocks boolean NOT NULL DEFAULT false,
  second_blocks boolean NOT NULL DEFAULT false,
  CHECK (first_user COLLATE "C" < second_user COLLATE "C"),
  CHECK (requested_by IS NULL OR requested_by IN (first_user,second_user)),
  CHECK (NOT friends OR requested_by IS NULL),
  CHECK (NOT (first_blocks OR second_blocks) OR (NOT friends AND requested_by IS NULL)),
  PRIMARY KEY(first_user,second_user)
);
CREATE INDEX madevi_line_relationships_second_idx ON madevi_line_relationships(second_user);
ALTER TABLE madevi_reports ADD COLUMN line_subject text;
