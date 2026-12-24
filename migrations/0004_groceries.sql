CREATE TABLE grocery_lists (
 household_id TEXT NOT NULL REFERENCES households(id),
 id TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 archived_at TEXT,
 archived_by TEXT,
 CHECK((archived_at IS NULL)=(archived_by IS NULL)),
 PRIMARY KEY(household_id,id)
) STRICT;
CREATE INDEX grocery_active_lists ON grocery_lists(household_id,archived_at,created_at,id);
CREATE TABLE grocery_items (
 household_id TEXT NOT NULL,
 id TEXT NOT NULL,
 list_id TEXT NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
 quantity TEXT NOT NULL DEFAULT '',
 unit TEXT NOT NULL DEFAULT '',
 category TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 checked_at TEXT,
 checked_by TEXT,
 archived_at TEXT,
 archived_by TEXT,
 CHECK((checked_at IS NULL)=(checked_by IS NULL)),
 CHECK((archived_at IS NULL)=(archived_by IS NULL)),
 PRIMARY KEY(household_id,id),
 FOREIGN KEY(household_id,list_id) REFERENCES grocery_lists(household_id,id)
) STRICT;
CREATE INDEX grocery_by_list ON grocery_items(household_id,list_id,archived_at,checked_at,id);
CREATE TABLE grocery_operations (
 household_id TEXT NOT NULL REFERENCES households(id),
 principal TEXT NOT NULL,
 request_key TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 attempt TEXT NOT NULL UNIQUE,
 result_id TEXT NOT NULL,
 result_version INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 PRIMARY KEY(household_id,principal,request_key)
) STRICT;
CREATE INDEX grocery_expiry ON grocery_operations(expires_at);
