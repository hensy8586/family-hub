CREATE TABLE memberships (
 household_id TEXT NOT NULL REFERENCES households(id),
 id TEXT NOT NULL,
 display_name TEXT NOT NULL,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 PRIMARY KEY(household_id,id)
) STRICT;
CREATE TABLE sessions (
 digest TEXT PRIMARY KEY,
 id TEXT NOT NULL UNIQUE,
 household_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('adult','display')),
 issued_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 idle_until INTEGER NOT NULL,
 revoked_at INTEGER,
 FOREIGN KEY(household_id,member_id) REFERENCES memberships(household_id,id)
) STRICT;
CREATE INDEX sessions_member ON sessions(household_id,member_id,kind,revoked_at);
