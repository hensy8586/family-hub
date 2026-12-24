CREATE TABLE calendar_events (
 household_id TEXT NOT NULL REFERENCES households(id),
 id TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 stop_before TEXT,
 archived_at TEXT,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
 PRIMARY KEY(household_id,id)
) STRICT;
CREATE INDEX calendar_active ON calendar_events(household_id,archived_at,id);
CREATE TABLE calendar_exceptions (
 household_id TEXT NOT NULL,
 event_id TEXT NOT NULL,
 slot TEXT NOT NULL,
 replacement TEXT CHECK(replacement IS NULL OR json_valid(replacement)),
 version INTEGER NOT NULL CHECK(version > 0),
 PRIMARY KEY(household_id,event_id,slot),
 FOREIGN KEY(household_id,event_id) REFERENCES calendar_events(household_id,id)
) STRICT;
CREATE TABLE calendar_operations (
 household_id TEXT NOT NULL REFERENCES households(id),
 principal TEXT NOT NULL,
 request_key TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 attempt TEXT NOT NULL UNIQUE,
 result_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 PRIMARY KEY(household_id,principal,request_key)
) STRICT;
