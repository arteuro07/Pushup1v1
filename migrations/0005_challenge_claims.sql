-- Récompenses des défis quotidiens et hebdomadaires, réclamables une seule fois par période.
CREATE TABLE IF NOT EXISTS challenge_claims (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL,
  period_key TEXT NOT NULL,
  xp INTEGER NOT NULL CHECK (xp > 0),
  claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, challenge_id, period_key)
);
CREATE INDEX IF NOT EXISTS idx_challenge_claims_user ON challenge_claims(user_id, claimed_at);
