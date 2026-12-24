CREATE TABLE tasks (
 household_id TEXT NOT NULL REFERENCES households(id),
 id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160),
 notes TEXT NOT NULL,
 assignee_id TEXT,
 category TEXT NOT NULL,
 priority TEXT NOT NULL CHECK(priority IN ('normal','high','low')),
 due_date TEXT,
 recurrence TEXT CHECK(recurrence IN ('daily','weekly','monthly','yearly')),
 step INTEGER NOT NULL DEFAULT 1 CHECK(step BETWEEN 1 AND 99),
 until_date TEXT CHECK(until_date IS NULL OR until_date >= due_date),
 stop_before TEXT,
 archived_at TEXT,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version > 0),
 CHECK(recurrence IS NULL OR due_date IS NOT NULL),
 PRIMARY KEY(household_id,id),
 FOREIGN KEY(household_id,assignee_id) REFERENCES memberships(household_id,id)
) STRICT;
CREATE INDEX tasks_assignee ON tasks(household_id,assignee_id);
CREATE TABLE task_instances (
 household_id TEXT NOT NULL,
 task_id TEXT NOT NULL,
 slot TEXT NOT NULL,
 moved_to TEXT,
 state TEXT NOT NULL CHECK(state IN ('open','completed','skipped')),
 version INTEGER NOT NULL CHECK(version > 0),
 PRIMARY KEY(household_id,task_id,slot),
 FOREIGN KEY(household_id,task_id) REFERENCES tasks(household_id,id)
) STRICT;
CREATE INDEX task_instances_date ON task_instances(household_id,moved_to,slot);
CREATE TABLE task_actions (
 sequence INTEGER PRIMARY KEY,
 household_id TEXT NOT NULL,
 task_id TEXT NOT NULL,
 slot TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('complete','reopen','move','skip','restore')),
 actor TEXT NOT NULL,
 title TEXT NOT NULL,
 due_date TEXT,
 happened_at TEXT NOT NULL,
 FOREIGN KEY(household_id,task_id,slot) REFERENCES task_instances(household_id,task_id,slot)
) STRICT;
CREATE INDEX task_actions_history ON task_actions(household_id,sequence);
CREATE TABLE task_operations (
 household_id TEXT NOT NULL REFERENCES households(id),
 principal TEXT NOT NULL,
 request_key TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 attempt TEXT NOT NULL UNIQUE,
 result_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 PRIMARY KEY(household_id,principal,request_key)
) STRICT;
