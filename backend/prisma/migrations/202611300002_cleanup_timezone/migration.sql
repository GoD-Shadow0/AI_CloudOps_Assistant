-- A cleanup deadline represents an instant even when a database connection uses local time.
ALTER TABLE "PendingDeletion"
  ALTER COLUMN "retryAt" TYPE TIMESTAMPTZ(3)
  USING "retryAt" AT TIME ZONE current_setting('TimeZone');
