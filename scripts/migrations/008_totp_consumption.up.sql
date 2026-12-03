CREATE TABLE madevi_totp_consumptions (
  factor_id text NOT NULL REFERENCES "twoFactor"(id) ON DELETE CASCADE,
  proof bytea NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (factor_id, proof)
);
