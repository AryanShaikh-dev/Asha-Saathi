-- CreateEnum
CREATE TYPE "VisitType" AS ENUM ('pregnancy_checkup', 'newborn_visit', 'vaccination_followup');

-- CreateEnum
CREATE TYPE "RecordLanguage" AS ENUM ('mr', 'hi', 'en', 'mixed');

-- CreateEnum
CREATE TYPE "RecordSource" AS ENUM ('voice', 'tap', 'demo');

-- CreateTable
CREATE TABLE "visit_records" (
    "id" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "beneficiaryName" TEXT NOT NULL,
    "visitType" "VisitType" NOT NULL,
    "childAgeMonths" INTEGER,
    "topic" TEXT,
    "vaccineDue" TEXT,
    "nextVisitDate" DATE NOT NULL,
    "dangerSigns" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "referralFlag" BOOLEAN NOT NULL DEFAULT false,
    "language" "RecordLanguage" NOT NULL DEFAULT 'mr',
    "source" "RecordSource" NOT NULL DEFAULT 'voice',
    "confidence" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "visit_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "visit_records_clientId_key" ON "visit_records"("clientId");

-- CreateIndex
CREATE INDEX "visit_records_createdAt_id_idx" ON "visit_records"("createdAt" DESC, "id" DESC);
