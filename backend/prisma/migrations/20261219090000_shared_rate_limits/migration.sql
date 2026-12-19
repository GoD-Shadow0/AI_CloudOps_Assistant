CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "hits" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit" ("expiresAt");
