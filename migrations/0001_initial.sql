-- PushUp 2.0 initial relational schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS duels (
  id TEXT PRIMARY KEY,
  invite_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'ready', 'active', 'completed', 'cancelled')),
  target_reps INTEGER,
  created_by TEXT NOT NULL REFERENCES users(id),
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS duel_participants (
  duel_id TEXT NOT NULL REFERENCES duels(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  reps INTEGER NOT NULL DEFAULT 0 CHECK (reps >= 0),
  finished_at TEXT,
  PRIMARY KEY (duel_id, user_id)
);

CREATE TABLE IF NOT EXISTS pushup_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  duel_id TEXT REFERENCES duels(id),
  reps INTEGER NOT NULL CHECK (reps >= 0),
  duration_seconds INTEGER CHECK (duration_seconds >= 0),
  validation_method TEXT NOT NULL DEFAULT 'manual'
    CHECK (validation_method IN ('manual', 'camera')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_duels_status_created ON duels(status, created_at);
CREATE INDEX IF NOT EXISTS idx_participants_user ON duel_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_created ON pushup_sessions(user_id, created_at);
