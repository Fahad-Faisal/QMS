-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'STUDENT');

-- CreateEnum
CREATE TYPE "ShiftType" AS ENUM ('SHIFT_1', 'SHIFT_2');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "QueueStatus" AS ENUM ('OPEN', 'ACTIVE', 'PAUSED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "EntryStatus" AS ENUM ('WAITING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('QR', 'MANUAL', 'ADMIN');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "rollNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "avatarUrl" TEXT,
    "gender" "Gender" NOT NULL DEFAULT 'MALE',
    "shift" "ShiftType" NOT NULL DEFAULT 'SHIFT_1',
    "role" "UserRole" NOT NULL DEFAULT 'STUDENT',
    "passwordHash" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QueueSession" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "shift" "ShiftType",
    "startTime" TIMESTAMP(3) NOT NULL,
    "estimatedEndTime" TIMESTAMP(3) NOT NULL,
    "minutesPerTurn" INTEGER NOT NULL DEFAULT 10,
    "qrToken" TEXT NOT NULL,
    "status" "QueueStatus" NOT NULL DEFAULT 'OPEN',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QueueSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QueueEntry" (
    "id" TEXT NOT NULL,
    "queueId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "serialNo" INTEGER NOT NULL,
    "status" "EntryStatus" NOT NULL DEFAULT 'WAITING',
    "checkInMethod" "CheckInMethod" NOT NULL DEFAULT 'QR',
    "deviceToken" TEXT,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "turnStartedAt" TIMESTAMP(3),
    "turnEndedAt" TIMESTAMP(3),
    "allocatedSeconds" INTEGER NOT NULL DEFAULT 600,
    "durationSeconds" INTEGER,
    "overtimeSeconds" INTEGER,
    "notifiedAt" TIMESTAMP(3),
    "notifyMessage" TEXT,
    "notes" TEXT,

    CONSTRAINT "QueueEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TurnAlert" (
    "id" TEXT NOT NULL,
    "queueId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "positionAhead" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TurnAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_rollNo_key" ON "User"("rollNo");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_shift_idx" ON "User"("shift");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_name_idx" ON "User"("name");

-- CreateIndex
CREATE UNIQUE INDEX "QueueSession_qrToken_key" ON "QueueSession"("qrToken");

-- CreateIndex
CREATE INDEX "QueueSession_date_idx" ON "QueueSession"("date");

-- CreateIndex
CREATE INDEX "QueueSession_status_idx" ON "QueueSession"("status");

-- CreateIndex
CREATE INDEX "QueueEntry_queueId_serialNo_idx" ON "QueueEntry"("queueId", "serialNo");

-- CreateIndex
CREATE INDEX "QueueEntry_queueId_status_idx" ON "QueueEntry"("queueId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "QueueEntry_queueId_studentId_key" ON "QueueEntry"("queueId", "studentId");

-- CreateIndex
CREATE INDEX "TurnAlert_queueId_studentId_idx" ON "TurnAlert"("queueId", "studentId");

-- CreateIndex
CREATE INDEX "TurnAlert_createdAt_idx" ON "TurnAlert"("createdAt");

-- AddForeignKey
ALTER TABLE "QueueSession" ADD CONSTRAINT "QueueSession_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueEntry" ADD CONSTRAINT "QueueEntry_queueId_fkey" FOREIGN KEY ("queueId") REFERENCES "QueueSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueEntry" ADD CONSTRAINT "QueueEntry_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TurnAlert" ADD CONSTRAINT "TurnAlert_queueId_fkey" FOREIGN KEY ("queueId") REFERENCES "QueueSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TurnAlert" ADD CONSTRAINT "TurnAlert_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "QueueEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TurnAlert" ADD CONSTRAINT "TurnAlert_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
