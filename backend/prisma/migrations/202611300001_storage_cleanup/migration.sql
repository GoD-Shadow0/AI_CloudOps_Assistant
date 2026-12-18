CREATE TABLE "PendingDeletion" (
  "kind" TEXT NOT NULL, "key" TEXT NOT NULL,
  "retryAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("kind","key")
);
CREATE INDEX "PendingDeletion_retryAt_idx" ON "PendingDeletion" ("retryAt");

CREATE FUNCTION queue_cloudops_deletion() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'LogFile' THEN
    INSERT INTO "PendingDeletion" ("kind","key") VALUES ('log',OLD."storageKey") ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO "PendingDeletion" ("kind","key") VALUES ('documents',OLD."id") ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER "LogFile_cleanup" AFTER DELETE ON "LogFile" FOR EACH ROW EXECUTE FUNCTION queue_cloudops_deletion();
CREATE TRIGGER "User_cleanup" AFTER DELETE ON "User" FOR EACH ROW EXECUTE FUNCTION queue_cloudops_deletion();
