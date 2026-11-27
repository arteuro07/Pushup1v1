-- Amis, présence en ligne et nouvelles activités
ALTER TABLE users ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN in_duel INTEGER NOT NULL DEFAULT 0;

-- Une seule ligne par paire de joueurs (identifiants triés)
CREATE TABLE IF NOT EXISTS friendships (
  user_low TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_low, user_high)
);
CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(user_high);

ALTER TABLE duel_results ADD COLUMN activity TEXT NOT NULL DEFAULT 'pushup';
