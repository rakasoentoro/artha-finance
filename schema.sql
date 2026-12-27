-- Artha Shared Family Finance Database (Cloudflare D1)
-- Stores the unified family ledger state with optimistic version tracking.

CREATE TABLE IF NOT EXISTS family_ledger (
  id TEXT PRIMARY KEY,
  state_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);
