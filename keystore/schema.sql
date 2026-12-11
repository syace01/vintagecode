-- One row per device identity that finished a Work.ink gate. `checkpoints` is the ladder step
-- (1 = 24h, 2 = 36h, 3 = 42h) and never goes past the last tier.
CREATE TABLE IF NOT EXISTS gates (
  uid TEXT PRIMARY KEY,
  checkpoints INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- A key is minted when the gate completes and waits here until the app claims it.
CREATE TABLE IF NOT EXISTS pending (
  uid TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  hours INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

-- The key itself. `hours` is fixed when it is minted, so a later gate cannot lengthen an old lease.
CREATE TABLE IF NOT EXISTS keys (
  key TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  hours INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Three devices per key. The hwid is the app's full device id (`vc-` plus 32 hex), not a prefix:
-- gate.tsx sends `device()` on /v1/activate, and the lease is signed over that exact string.
CREATE TABLE IF NOT EXISTS devices (
  key TEXT NOT NULL,
  hwid TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  PRIMARY KEY (key, hwid)
);

CREATE INDEX IF NOT EXISTS keys_by_uid ON keys (uid);

-- A fixed-window counter per address. /v1/activate is the only route that takes an attacker-supplied
-- value and answers yes or no about it, so it is the only one that needs a ceiling. The window is
-- ten minutes and the limit lives in src/index.ts; a row older than the current window is dead
-- weight and gets swept.
CREATE TABLE IF NOT EXISTS throttle (
  bucket TEXT NOT NULL,
  window INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (bucket, window)
);

CREATE INDEX IF NOT EXISTS throttle_by_window ON throttle (window);
