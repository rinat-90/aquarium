-- AlterTable
ALTER TABLE "Fish" ADD COLUMN "shareCode" TEXT,
ADD COLUMN "sharePictureKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Fish_shareCode_key" ON "Fish"("shareCode");
