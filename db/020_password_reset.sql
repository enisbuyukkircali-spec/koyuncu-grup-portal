CREATE TABLE IF NOT EXISTS password_reset_challenges (
  id_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id),
  account_snapshot text NOT NULL,
  code_hash text,
  code_expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  grant_hash text UNIQUE,
  grant_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_reset_user_idx ON password_reset_challenges(user_id);
CREATE INDEX IF NOT EXISTS password_reset_expiry_idx ON password_reset_challenges(code_expires_at);

