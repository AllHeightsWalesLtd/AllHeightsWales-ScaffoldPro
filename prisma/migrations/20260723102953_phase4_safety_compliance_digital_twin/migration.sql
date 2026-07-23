-- CreateEnum
CREATE TYPE "SignatureKind" AS ENUM ('ACKNOWLEDGEMENT', 'APPROVAL', 'CUSTOMER', 'INSPECTOR');

-- CreateEnum
CREATE TYPE "RamsStatus" AS ENUM ('DRAFT', 'AWAITING_APPROVAL', 'APPROVED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "BriefingType" AS ENUM ('TOOLBOX_TALK', 'SITE_INDUCTION');

-- CreateEnum
CREATE TYPE "ScaffoldStatus" AS ENUM ('ERECTED', 'ON_HIRE', 'DEFECTS', 'INSPECTION_OVERDUE', 'DISMANTLED');

-- CreateEnum
CREATE TYPE "InspectionType" AS ENUM ('INITIAL', 'SEVEN_DAY', 'POST_ALTERATION', 'POST_SEVERE_WEATHER', 'DEFECT_FOLLOW_UP', 'CUSTOMER_REQUESTED');

-- CreateEnum
CREATE TYPE "InspectionStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'OVERDUE');

-- CreateEnum
CREATE TYPE "InspectionResult" AS ENUM ('PASS', 'PASS_WITH_DEFECTS', 'FAIL');

-- CreateEnum
CREATE TYPE "DefectSeverity" AS ENUM ('MINOR', 'MAJOR', 'CRITICAL');

-- CreateEnum
CREATE TYPE "DefectStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "Signature" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "kind" "SignatureKind" NOT NULL,
    "signerName" TEXT NOT NULL,
    "role" TEXT,
    "employeeId" TEXT,
    "userId" TEXT,
    "signatureData" TEXT NOT NULL,
    "ipAddress" TEXT,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Signature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SafetyPhoto" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "uploadedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafetyPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RamsTemplate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "content" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RamsTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RamsDocument" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "RamsStatus" NOT NULL DEFAULT 'DRAFT',
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "templateId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RamsDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RamsVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ramsId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RamsVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SafetyBriefing" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "type" "BriefingType" NOT NULL DEFAULT 'TOOLBOX_TALK',
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "ramsId" TEXT,
    "supervisorEmployeeId" TEXT,
    "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafetyBriefing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Handover" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "supervisorEmployeeId" TEXT,
    "notes" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Handover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Scaffold" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "customerId" TEXT,
    "siteId" TEXT,
    "handoverId" TEXT,
    "qrToken" TEXT NOT NULL,
    "scaffoldType" TEXT,
    "description" TEXT,
    "lengthMetres" DOUBLE PRECISION,
    "widthMetres" DOUBLE PRECISION,
    "lifts" INTEGER,
    "gpsLat" DOUBLE PRECISION,
    "gpsLng" DOUBLE PRECISION,
    "address" TEXT,
    "supervisorEmployeeId" TEXT,
    "status" "ScaffoldStatus" NOT NULL DEFAULT 'ERECTED',
    "erectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hireStart" TIMESTAMP(3),
    "hireEnd" TIMESTAMP(3),
    "dismantledAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Scaffold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScaffoldTimelineEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "scaffoldId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "actorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScaffoldTimelineEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inspection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "scaffoldId" TEXT NOT NULL,
    "jobId" TEXT,
    "reference" TEXT NOT NULL,
    "type" "InspectionType" NOT NULL,
    "status" "InspectionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "inspectorEmployeeId" TEXT,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "checklist" JSONB,
    "result" "InspectionResult",
    "notes" TEXT,
    "nextInspectionId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Defect" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "scaffoldId" TEXT NOT NULL,
    "inspectionId" TEXT,
    "jobId" TEXT,
    "reference" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "DefectSeverity" NOT NULL,
    "status" "DefectStatus" NOT NULL DEFAULT 'OPEN',
    "responsibleEmployeeId" TEXT,
    "targetDate" TIMESTAMP(3),
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Defect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CorrectiveAction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "defectId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assignedToEmployeeId" TEXT,
    "dueDate" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CorrectiveAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Signature_tenantId_idx" ON "Signature"("tenantId");

-- CreateIndex
CREATE INDEX "Signature_tenantId_entityType_entityId_idx" ON "Signature"("tenantId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "SafetyPhoto_tenantId_entityType_entityId_idx" ON "SafetyPhoto"("tenantId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "RamsTemplate_tenantId_idx" ON "RamsTemplate"("tenantId");

-- CreateIndex
CREATE INDEX "RamsDocument_tenantId_idx" ON "RamsDocument"("tenantId");

-- CreateIndex
CREATE INDEX "RamsDocument_jobId_idx" ON "RamsDocument"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "RamsDocument_tenantId_reference_key" ON "RamsDocument"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "RamsVersion_tenantId_idx" ON "RamsVersion"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "RamsVersion_ramsId_version_key" ON "RamsVersion"("ramsId", "version");

-- CreateIndex
CREATE INDEX "SafetyBriefing_tenantId_idx" ON "SafetyBriefing"("tenantId");

-- CreateIndex
CREATE INDEX "SafetyBriefing_jobId_idx" ON "SafetyBriefing"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "SafetyBriefing_tenantId_reference_key" ON "SafetyBriefing"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "Handover_tenantId_idx" ON "Handover"("tenantId");

-- CreateIndex
CREATE INDEX "Handover_jobId_idx" ON "Handover"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "Handover_tenantId_reference_key" ON "Handover"("tenantId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "Scaffold_handoverId_key" ON "Scaffold"("handoverId");

-- CreateIndex
CREATE UNIQUE INDEX "Scaffold_qrToken_key" ON "Scaffold"("qrToken");

-- CreateIndex
CREATE INDEX "Scaffold_tenantId_idx" ON "Scaffold"("tenantId");

-- CreateIndex
CREATE INDEX "Scaffold_tenantId_status_idx" ON "Scaffold"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Scaffold_tenantId_reference_key" ON "Scaffold"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "ScaffoldTimelineEvent_tenantId_idx" ON "ScaffoldTimelineEvent"("tenantId");

-- CreateIndex
CREATE INDEX "ScaffoldTimelineEvent_scaffoldId_createdAt_idx" ON "ScaffoldTimelineEvent"("scaffoldId", "createdAt");

-- CreateIndex
CREATE INDEX "Inspection_tenantId_idx" ON "Inspection"("tenantId");

-- CreateIndex
CREATE INDEX "Inspection_tenantId_status_idx" ON "Inspection"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Inspection_scaffoldId_idx" ON "Inspection"("scaffoldId");

-- CreateIndex
CREATE UNIQUE INDEX "Inspection_tenantId_reference_key" ON "Inspection"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "Defect_tenantId_idx" ON "Defect"("tenantId");

-- CreateIndex
CREATE INDEX "Defect_tenantId_status_idx" ON "Defect"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Defect_scaffoldId_idx" ON "Defect"("scaffoldId");

-- CreateIndex
CREATE UNIQUE INDEX "Defect_tenantId_reference_key" ON "Defect"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "CorrectiveAction_tenantId_idx" ON "CorrectiveAction"("tenantId");

-- CreateIndex
CREATE INDEX "CorrectiveAction_defectId_idx" ON "CorrectiveAction"("defectId");

-- AddForeignKey
ALTER TABLE "Signature" ADD CONSTRAINT "Signature_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyPhoto" ADD CONSTRAINT "SafetyPhoto_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsTemplate" ADD CONSTRAINT "RamsTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsDocument" ADD CONSTRAINT "RamsDocument_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsDocument" ADD CONSTRAINT "RamsDocument_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsVersion" ADD CONSTRAINT "RamsVersion_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RamsVersion" ADD CONSTRAINT "RamsVersion_ramsId_fkey" FOREIGN KEY ("ramsId") REFERENCES "RamsDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyBriefing" ADD CONSTRAINT "SafetyBriefing_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafetyBriefing" ADD CONSTRAINT "SafetyBriefing_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handover" ADD CONSTRAINT "Handover_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scaffold" ADD CONSTRAINT "Scaffold_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scaffold" ADD CONSTRAINT "Scaffold_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scaffold" ADD CONSTRAINT "Scaffold_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "Handover"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaffoldTimelineEvent" ADD CONSTRAINT "ScaffoldTimelineEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScaffoldTimelineEvent" ADD CONSTRAINT "ScaffoldTimelineEvent_scaffoldId_fkey" FOREIGN KEY ("scaffoldId") REFERENCES "Scaffold"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_scaffoldId_fkey" FOREIGN KEY ("scaffoldId") REFERENCES "Scaffold"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inspection" ADD CONSTRAINT "Inspection_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_scaffoldId_fkey" FOREIGN KEY ("scaffoldId") REFERENCES "Scaffold"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Defect" ADD CONSTRAINT "Defect_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveAction" ADD CONSTRAINT "CorrectiveAction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CorrectiveAction" ADD CONSTRAINT "CorrectiveAction_defectId_fkey" FOREIGN KEY ("defectId") REFERENCES "Defect"("id") ON DELETE CASCADE ON UPDATE CASCADE;
