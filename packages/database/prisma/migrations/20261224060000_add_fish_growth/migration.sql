-- AlterTable
ALTER TABLE "Fish" ADD COLUMN     "lastMealAt" TIMESTAMP(3),
ADD COLUMN     "meals" INTEGER NOT NULL DEFAULT 0;

-- Fish that live here already are grown up, so none of them shrinks.
UPDATE "Fish" SET "meals" = 8;
