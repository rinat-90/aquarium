-- CreateTable
CREATE TABLE "PackOwnership" (
    "userId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackOwnership_pkey" PRIMARY KEY ("userId","packId")
);

-- AddForeignKey
ALTER TABLE "PackOwnership" ADD CONSTRAINT "PackOwnership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
