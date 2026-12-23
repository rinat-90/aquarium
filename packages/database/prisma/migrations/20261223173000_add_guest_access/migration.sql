-- AlterTable
ALTER TABLE "Aquarium" ADD COLUMN "guestCode" TEXT;

-- AlterTable
ALTER TABLE "Fish" ADD COLUMN "fromGuest" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "Aquarium_guestCode_key" ON "Aquarium"("guestCode");
