-- AlterTable
ALTER TABLE `site` ADD COLUMN `openingDate` DATE NULL,
    ADD COLUMN `openingLitres` DECIMAL(14, 3) NULL;

-- CreateTable
CREATE TABLE `list_item` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `listKey` VARCHAR(30) NOT NULL,
    `label` VARCHAR(60) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `list_item_listKey_label_key`(`listKey`, `label`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_report` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `siteId` INTEGER NOT NULL,
    `reportDate` DATE NOT NULL,
    `received` DECIMAL(14, 3) NOT NULL,
    `pricePerLitre` DECIMAL(14, 3) NULL,
    `used` DECIMAL(14, 3) NOT NULL,
    `adjustment` DECIMAL(14, 3) NOT NULL,
    `opening` DECIMAL(14, 3) NOT NULL,
    `closing` DECIMAL(14, 3) NOT NULL,
    `status` ENUM('draft', 'submitted', 'verified') NOT NULL DEFAULT 'draft',
    `tripsDay` INTEGER NULL,
    `tripsNight` INTEGER NULL,
    `tonnageDay` DECIMAL(14, 3) NULL,
    `tonnageNight` DECIMAL(14, 3) NULL,
    `remarks` VARCHAR(2000) NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdBy` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `submittedBy` VARCHAR(80) NULL,
    `submittedAt` DATETIME(3) NULL,
    `verifiedBy` VARCHAR(80) NULL,
    `verifiedAt` DATETIME(3) NULL,
    `deletedAt` DATETIME(3) NULL,
    `deletedBy` VARCHAR(36) NULL,
    `deleteReason` VARCHAR(300) NULL,

    INDEX `daily_report_status_reportDate_idx`(`status`, `reportDate`),
    UNIQUE INDEX `daily_report_siteId_reportDate_key`(`siteId`, `reportDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `issue_line` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `position` INTEGER NOT NULL,
    `vehicleTypeId` INTEGER NULL,
    `purpose` VARCHAR(80) NULL,
    `registration` VARCHAR(40) NOT NULL,
    `meterKey` VARCHAR(40) NOT NULL,
    `litres` DECIMAL(14, 3) NOT NULL,
    `startMeter` DECIMAL(14, 3) NULL,
    `closeMeter` DECIMAL(14, 3) NULL,
    `run` DECIMAL(14, 3) NULL,
    `meterUnit` ENUM('hours', 'km') NOT NULL,
    `runTyped` BOOLEAN NOT NULL DEFAULT false,
    `holes` INTEGER NULL,
    `holeDepthFt` DECIMAL(14, 3) NULL,
    `trips` INTEGER NULL,
    `tonnage` DECIMAL(14, 3) NULL,
    `breakdown` BOOLEAN NOT NULL DEFAULT false,
    `remarks` VARCHAR(500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `issue_line_reportId_idx`(`reportId`),
    INDEX `issue_line_meterKey_idx`(`meterKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_adjustment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `reportId` INTEGER NOT NULL,
    `litres` DECIMAL(14, 3) NOT NULL,
    `reason` VARCHAR(300) NOT NULL,
    `createdBy` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `stock_adjustment_reportId_idx`(`reportId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `daily_report` ADD CONSTRAINT `daily_report_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `issue_line` ADD CONSTRAINT `issue_line_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `daily_report`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `issue_line` ADD CONSTRAINT `issue_line_vehicleTypeId_fkey` FOREIGN KEY (`vehicleTypeId`) REFERENCES `list_item`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_adjustment` ADD CONSTRAINT `stock_adjustment_reportId_fkey` FOREIGN KEY (`reportId`) REFERENCES `daily_report`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Stock can never be negative or disagree with itself, whatever the application does.
ALTER TABLE `daily_report` ADD CONSTRAINT `daily_report_stock_check`
    CHECK (`received` >= 0 AND `used` >= 0 AND `opening` >= 0 AND `closing` >= 0
      AND `closing` = `opening` + `received` + `adjustment` - `used`);
ALTER TABLE `issue_line` ADD CONSTRAINT `issue_line_litres_check` CHECK (`litres` >= 0);
