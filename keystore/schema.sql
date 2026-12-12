-- One row per device identity that finished a Work.ink gate. `checkpoints` is the ladder step
-- (1 = 24h, 2 = 36h, 3 = 42h) and never goes past the last tier.
CREATE TABLE IF NOT EXISTS gates (
  uid TEXT PRIMARY KEY,
  checkpoints INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  -- When the ladder was found to have reset, as the expiry time of the last key. NULL means no reset
  -- has been seen for this device, and a completed gate clears it again.
  reset_at INTEGER
);

-- A database created before `reset_at` existed needs one line, run once:
--   ALTER TABLE gates ADD COLUMN reset_at INTEGER;
-- The code reads and writes the column inside a guard, so a database without it keeps working and
-- only loses the stamp.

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

-- Three devices per key. `hwid` is a keyed hash of the app's device id (`vh-` plus 32 hex), written by
-- src/device.ts: the table answers "has this machine taken a seat on this key" without holding any machine's id.
-- A row written before that change still holds the bare id (`vc-` plus 32 hex); activate and the seat release
-- accept both shapes, so a returning device keeps its seat.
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

-- Keys that must not mint another lease. `key_id` is the short id a lease carries (see
-- src/keyid.ts), not the key itself, so this table is useless to anyone who reads it.
CREATE TABLE IF NOT EXISTS revoked (
  key_id TEXT PRIMARY KEY,
  revoked_at INTEGER NOT NULL,
  reason TEXT
);
