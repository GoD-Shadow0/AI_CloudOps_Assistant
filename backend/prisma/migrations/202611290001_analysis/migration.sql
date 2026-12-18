CREATE TYPE "JobStatus" AS ENUM ('PENDING','PROCESSING','COMPLETED','FAILED');
CREATE TABLE "AIAnalysis" (
 "id" TEXT PRIMARY KEY, "logFileId" TEXT NOT NULL UNIQUE REFERENCES "LogFile"("id") ON DELETE CASCADE,
 "status" "JobStatus" NOT NULL DEFAULT 'PENDING', "result" JSONB, "error" TEXT, "lease" TEXT,
 "leaseUntil" TIMESTAMP(3), "attempts" INTEGER NOT NULL DEFAULT 0,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AIAnalysis_status_leaseUntil_idx" ON "AIAnalysis"("status","leaseUntil");
CREATE INDEX "Project_userId_idx" ON "Project"("userId");
CREATE INDEX "Deployment_projectId_createdAt_idx" ON "Deployment"("projectId","createdAt");
