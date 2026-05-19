-- CreateEnum
CREATE TYPE "IncidentImpact" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "IncidentUrgency" AS ENUM ('LOW', 'MEDIUM', 'URGENT');

-- CreateEnum
CREATE TYPE "ContractPriority" AS ENUM ('P1', 'P2', 'P3');

-- AlterTable
ALTER TABLE "Ticket"
ADD COLUMN "ackAt" TIMESTAMP(3),
ADD COLUMN "contractPriority" "ContractPriority" NOT NULL DEFAULT 'P2',
ADD COLUMN "gtiDueAt" TIMESTAMP(3),
ADD COLUMN "impact" "IncidentImpact" NOT NULL DEFAULT 'MEDIUM',
ADD COLUMN "resolvedAt" TIMESTAMP(3),
ADD COLUMN "urgency" "IncidentUrgency" NOT NULL DEFAULT 'MEDIUM';
