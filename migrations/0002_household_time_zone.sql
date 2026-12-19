ALTER TABLE households ADD COLUMN time_zone TEXT NOT NULL
  DEFAULT 'America/Chicago' CHECK (length(trim(time_zone)) > 0);
