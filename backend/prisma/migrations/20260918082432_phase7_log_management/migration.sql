-- CreateTable
CREATE TABLE "LogFile" (
    "id" TEXT NOT NULL,
    "deploymentId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LogFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LogFile_deploymentId_key" ON "LogFile"("deploymentId");

-- CreateIndex
CREATE UNIQUE INDEX "LogFile_storageKey_key" ON "LogFile"("storageKey");

-- AddForeignKey
ALTER TABLE "LogFile" ADD CONSTRAINT "LogFile_deploymentId_fkey" FOREIGN KEY ("deploymentId") REFERENCES "Deployment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
