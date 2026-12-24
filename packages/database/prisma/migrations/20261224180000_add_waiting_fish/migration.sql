-- CreateTable
CREATE TABLE "WaitingFish" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT,
    "artist" TEXT,
    "size" DOUBLE PRECISION NOT NULL,
    "headDirection" TEXT,
    "image" BYTEA,
    "settledAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WaitingFish_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WaitingFish_codeHash_key" ON "WaitingFish"("codeHash");

-- CreateIndex
CREATE INDEX "WaitingFish_userId_idx" ON "WaitingFish"("userId");

-- CreateIndex
CREATE INDEX "WaitingFish_expiresAt_idx" ON "WaitingFish"("expiresAt");

-- AddForeignKey
ALTER TABLE "WaitingFish" ADD CONSTRAINT "WaitingFish_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
