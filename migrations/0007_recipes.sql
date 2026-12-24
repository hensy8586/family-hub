CREATE TABLE recipes (
 household_id TEXT NOT NULL REFERENCES households(id),
 id TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at TEXT NOT NULL,
 archived_at TEXT,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
 PRIMARY KEY(household_id,id)
) STRICT;
CREATE INDEX recipes_active ON recipes(household_id,archived_at,updated_at,id);
CREATE TABLE recipe_operations (
 household_id TEXT NOT NULL REFERENCES households(id),
 principal TEXT NOT NULL,
 request_key TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 attempt TEXT NOT NULL UNIQUE,
 result_id TEXT NOT NULL,
 item_count INTEGER NOT NULL CHECK(item_count>=0),
 expires_at INTEGER NOT NULL,
 PRIMARY KEY(household_id,principal,request_key)
) STRICT;
