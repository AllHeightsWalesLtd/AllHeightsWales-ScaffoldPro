-- CreateEnum
CREATE TYPE "StockCategory" AS ENUM ('STANDARD', 'LEDGER', 'TRANSOM', 'BOARD', 'BASE_PLATE', 'SOLE_BOARD', 'JACK', 'BRACE', 'TUBE', 'FITTING', 'GATE', 'LADDER', 'STAIR_TOWER', 'NETTING', 'MONOFLEX', 'SHRINK_WRAP', 'DEBRIS_NETTING', 'ANCILLARY');

-- CreateEnum
CREATE TYPE "StockInspectionStatus" AS ENUM ('OK', 'DUE', 'OVERDUE');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('RECEIPT', 'RESERVE', 'RELEASE', 'LOAD', 'RETURN', 'DAMAGE', 'REPAIR', 'ADJUST', 'WRITE_OFF');

-- CreateEnum
CREATE TYPE "LoadSheetStatus" AS ENUM ('DRAFT', 'LOADED', 'ON_SITE', 'PARTIALLY_RETURNED', 'RETURNED');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PlantType" AS ENUM ('FORKLIFT', 'GENERATOR', 'LIFTING_EQUIPMENT', 'POWER_TOOL', 'TELEHANDLER', 'OTHER');

-- CreateEnum
CREATE TYPE "PlantInspectionType" AS ENUM ('LOLER', 'PUWER', 'SERVICE', 'CALIBRATION', 'PAT');

-- CreateEnum
CREATE TYPE "PlantInspectionStatus" AS ENUM ('SCHEDULED', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "VehicleDefectStatus" AS ENUM ('REPORTED', 'IN_REPAIR', 'RESOLVED');

-- AlterTable
ALTER TABLE "JobMaterial" ADD COLUMN     "reservedQuantity" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "stockItemId" TEXT;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "driverEmployeeId" TEXT,
ADD COLUMN     "fuelType" TEXT,
ADD COLUMN     "lastServiceAt" TIMESTAMP(3),
ADD COLUMN     "mileage" INTEGER,
ADD COLUMN     "nextServiceAt" TIMESTAMP(3),
ADD COLUMN     "purchaseValue" DECIMAL(12,2),
ADD COLUMN     "serviceIntervalMonths" INTEGER;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "qrToken" TEXT NOT NULL,
    "category" "StockCategory" NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT,
    "currentQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "allocatedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "damagedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "repairQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minimumQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "purchaseValue" DECIMAL(12,2),
    "replacementCost" DECIMAL(12,2),
    "supplierId" TEXT,
    "purchaseDate" TIMESTAMP(3),
    "serviceScheduleMonths" INTEGER,
    "lastInspectedAt" TIMESTAMP(3),
    "inspectionStatus" "StockInspectionStatus" NOT NULL DEFAULT 'OK',
    "location" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "jobId" TEXT,
    "loadSheetId" TEXT,
    "reason" TEXT,
    "actorUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoadSheet" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "vehicleId" TEXT,
    "driverEmployeeId" TEXT,
    "supervisorEmployeeId" TEXT,
    "loadedByUserId" TEXT,
    "status" "LoadSheetStatus" NOT NULL DEFAULT 'DRAFT',
    "loadTime" TIMESTAMP(3),
    "returnTime" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoadSheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoadSheetLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "loadSheetId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "returnedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "damagedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "missingQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "LoadSheetLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "expectedDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseOrderLine" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "stockItemId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "receivedQuantity" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "PurchaseOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "qrToken" TEXT,
    "type" "PlantType" NOT NULL,
    "name" TEXT NOT NULL,
    "serialNumber" TEXT,
    "supplierId" TEXT,
    "purchaseDate" TIMESTAMP(3),
    "purchaseValue" DECIMAL(12,2),
    "location" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlantItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlantInspection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "plantItemId" TEXT NOT NULL,
    "type" "PlantInspectionType" NOT NULL,
    "status" "PlantInspectionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "inspectedAt" TIMESTAMP(3),
    "dueAt" TIMESTAMP(3) NOT NULL,
    "certificateRef" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlantInspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleDefect" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" TEXT,
    "status" "VehicleDefectStatus" NOT NULL DEFAULT 'REPORTED',
    "reportedByUserId" TEXT,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "VehicleDefect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleCheck" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "checkedByUserId" TEXT,
    "mileage" INTEGER,
    "passed" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FuelLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "jobId" TEXT,
    "litres" DECIMAL(10,2),
    "cost" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "mileage" INTEGER,
    "filledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FuelLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Supplier_tenantId_idx" ON "Supplier"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_tenantId_reference_key" ON "Supplier"("tenantId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_qrToken_key" ON "StockItem"("qrToken");

-- CreateIndex
CREATE INDEX "StockItem_tenantId_idx" ON "StockItem"("tenantId");

-- CreateIndex
CREATE INDEX "StockItem_tenantId_category_idx" ON "StockItem"("tenantId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_tenantId_reference_key" ON "StockItem"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "StockMovement_tenantId_idx" ON "StockMovement"("tenantId");

-- CreateIndex
CREATE INDEX "StockMovement_stockItemId_createdAt_idx" ON "StockMovement"("stockItemId", "createdAt");

-- CreateIndex
CREATE INDEX "LoadSheet_tenantId_idx" ON "LoadSheet"("tenantId");

-- CreateIndex
CREATE INDEX "LoadSheet_jobId_idx" ON "LoadSheet"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "LoadSheet_tenantId_reference_key" ON "LoadSheet"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "LoadSheetLine_tenantId_idx" ON "LoadSheetLine"("tenantId");

-- CreateIndex
CREATE INDEX "LoadSheetLine_loadSheetId_idx" ON "LoadSheetLine"("loadSheetId");

-- CreateIndex
CREATE INDEX "PurchaseOrder_tenantId_idx" ON "PurchaseOrder"("tenantId");

-- CreateIndex
CREATE INDEX "PurchaseOrder_tenantId_status_idx" ON "PurchaseOrder"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseOrder_tenantId_reference_key" ON "PurchaseOrder"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "PurchaseOrderLine_tenantId_idx" ON "PurchaseOrderLine"("tenantId");

-- CreateIndex
CREATE INDEX "PurchaseOrderLine_purchaseOrderId_idx" ON "PurchaseOrderLine"("purchaseOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "PlantItem_qrToken_key" ON "PlantItem"("qrToken");

-- CreateIndex
CREATE INDEX "PlantItem_tenantId_idx" ON "PlantItem"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "PlantItem_tenantId_reference_key" ON "PlantItem"("tenantId", "reference");

-- CreateIndex
CREATE INDEX "PlantInspection_tenantId_idx" ON "PlantInspection"("tenantId");

-- CreateIndex
CREATE INDEX "PlantInspection_tenantId_dueAt_idx" ON "PlantInspection"("tenantId", "dueAt");

-- CreateIndex
CREATE INDEX "PlantInspection_plantItemId_idx" ON "PlantInspection"("plantItemId");

-- CreateIndex
CREATE INDEX "VehicleDefect_tenantId_idx" ON "VehicleDefect"("tenantId");

-- CreateIndex
CREATE INDEX "VehicleDefect_vehicleId_idx" ON "VehicleDefect"("vehicleId");

-- CreateIndex
CREATE INDEX "VehicleCheck_tenantId_idx" ON "VehicleCheck"("tenantId");

-- CreateIndex
CREATE INDEX "VehicleCheck_vehicleId_idx" ON "VehicleCheck"("vehicleId");

-- CreateIndex
CREATE INDEX "FuelLog_tenantId_idx" ON "FuelLog"("tenantId");

-- CreateIndex
CREATE INDEX "FuelLog_vehicleId_idx" ON "FuelLog"("vehicleId");

-- AddForeignKey
ALTER TABLE "JobMaterial" ADD CONSTRAINT "JobMaterial_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadSheet" ADD CONSTRAINT "LoadSheet_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadSheet" ADD CONSTRAINT "LoadSheet_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadSheetLine" ADD CONSTRAINT "LoadSheetLine_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadSheetLine" ADD CONSTRAINT "LoadSheetLine_loadSheetId_fkey" FOREIGN KEY ("loadSheetId") REFERENCES "LoadSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoadSheetLine" ADD CONSTRAINT "LoadSheetLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderLine" ADD CONSTRAINT "PurchaseOrderLine_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantItem" ADD CONSTRAINT "PlantItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantInspection" ADD CONSTRAINT "PlantInspection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlantInspection" ADD CONSTRAINT "PlantInspection_plantItemId_fkey" FOREIGN KEY ("plantItemId") REFERENCES "PlantItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleDefect" ADD CONSTRAINT "VehicleDefect_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleDefect" ADD CONSTRAINT "VehicleDefect_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleCheck" ADD CONSTRAINT "VehicleCheck_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleCheck" ADD CONSTRAINT "VehicleCheck_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FuelLog" ADD CONSTRAINT "FuelLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
