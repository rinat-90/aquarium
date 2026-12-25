-- CreateTable
CREATE TABLE "Pack" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "themes" TEXT[],
    "species" TEXT[],
    "decorations" TEXT[],
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pack_pkey" PRIMARY KEY ("id")
);

-- The packs that were listed in the code until now.
INSERT INTO "Pack" ("id", "name", "price", "themes", "species", "decorations", "publishedAt", "createdAt") VALUES
    ('lost-worlds', 'Lost Worlds', 499, '{sunken-city,sunken-ruins}', '{octopus}', '{temple,statue,step-temple,ruin-column,ruin-arch}', '2026-12-24 20:00:00', '2026-12-24 20:00:00'),
    ('night-glow', 'Night Glow', 499, '{glowing-reef,midnight-sea}', '{jellyfish}', '{starlight-coral,starlight-fingers,glow-mushroom,glow-plant}', '2026-12-24 20:00:01', '2026-12-24 20:00:01'),
    ('big-reef', 'Big Reef', 499, '{coral-canyon,reef-cave}', '{shark,stingray}', '{coral-tower,reef-arch,plate-coral,tube-sponge}', '2026-12-24 20:00:02', '2026-12-24 20:00:02');

-- AlterTable. Every payment so far was for one of those packs.
ALTER TABLE "PackPurchase" ADD COLUMN "packName" TEXT, ADD COLUMN "amount" INTEGER;
UPDATE "PackPurchase" SET
    "packName" = COALESCE((SELECT "name" FROM "Pack" WHERE "Pack"."id" = "packId"), "packId"),
    "amount" = 499;
ALTER TABLE "PackPurchase" ALTER COLUMN "packName" SET NOT NULL, ALTER COLUMN "amount" SET NOT NULL;
