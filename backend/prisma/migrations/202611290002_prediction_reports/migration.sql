CREATE TABLE "Prediction" (
 "id" TEXT PRIMARY KEY, "analysisId" TEXT NOT NULL UNIQUE REFERENCES "AIAnalysis"("id") ON DELETE CASCADE,
 "riskScore" DOUBLE PRECISION NOT NULL CHECK ("riskScore" BETWEEN 0 AND 1),
 "successProbability" DOUBLE PRECISION NOT NULL CHECK ("successProbability" BETWEEN 0 AND 1),
 "category" TEXT NOT NULL, "modelVersion" TEXT NOT NULL, "trainingData" TEXT NOT NULL, "features" JSONB NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "Report" (
 "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 "deploymentId" TEXT NOT NULL REFERENCES "Deployment"("id") ON DELETE CASCADE,
 "title" TEXT NOT NULL, "snapshot" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Report_userId_createdAt_idx" ON "Report"("userId","createdAt");
