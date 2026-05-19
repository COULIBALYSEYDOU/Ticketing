-- CreateTable
CREATE TABLE "KpiTargetSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "gti" INTEGER NOT NULL DEFAULT 90,
    "sla" INTEGER NOT NULL DEFAULT 90,
    "p1Gti" INTEGER NOT NULL DEFAULT 95,
    "p1Sla" INTEGER NOT NULL DEFAULT 95,
    "p2Gti" INTEGER NOT NULL DEFAULT 90,
    "p2Sla" INTEGER NOT NULL DEFAULT 90,
    "p3Gti" INTEGER NOT NULL DEFAULT 85,
    "p3Sla" INTEGER NOT NULL DEFAULT 85,

    CONSTRAINT "KpiTargetSettings_pkey" PRIMARY KEY ("id")
);

-- Seed default singleton row
INSERT INTO "KpiTargetSettings" ("id")
VALUES ('default')
ON CONFLICT ("id") DO NOTHING;
