CREATE TABLE IF NOT EXISTS duel_results (
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opponent_name TEXT NOT NULL,
  opponent_type TEXT NOT NULL CHECK (opponent_type IN ('human','ai')),
  score INTEGER NOT NULL CHECK (score >= 0),
  opponent_score INTEGER NOT NULL CHECK (opponent_score >= 0),
  outcome TEXT NOT NULL CHECK (outcome IN ('win','loss','draw')),
  forfeit INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (match_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_results_user ON duel_results(user_id, created_at);
