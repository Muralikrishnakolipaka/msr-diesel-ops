-- AlterTable
ALTER TABLE `daily_report` ADD COLUMN `custom` JSON NULL;

-- AlterTable
ALTER TABLE `issue_line` ADD COLUMN `assetId` INTEGER NULL,
    ADD COLUMN `custom` JSON NULL;

-- CreateTable
CREATE TABLE `asset` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `typeId` INTEGER NULL,
    `make` VARCHAR(80) NOT NULL,
    `model` VARCHAR(160) NOT NULL,
    `registration` VARCHAR(40) NOT NULL,
    `chassis` VARCHAR(60) NOT NULL,
    `engine` VARCHAR(60) NOT NULL,
    `year` INTEGER NULL,
    `owner` VARCHAR(120) NOT NULL,
    `siteId` INTEGER NULL,
    `statusId` INTEGER NULL,
    `statusReason` VARCHAR(300) NOT NULL,
    `remarks` VARCHAR(500) NOT NULL,
    `registeredOn` DATE NULL,
    `insuranceOn` DATE NULL,
    `fitnessOn` DATE NULL,
    `taxOn` DATE NULL,
    `permitOn` DATE NULL,
    `pollutionOn` DATE NULL,
    `taxLifetime` BOOLEAN NOT NULL DEFAULT false,
    `soldOn` DATE NULL,
    `retiredAt` DATETIME(3) NULL,
    `custom` JSON NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `asset_siteId_idx`(`siteId`),
    INDEX `asset_registration_idx`(`registration`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `asset_assignment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `assetId` INTEGER NOT NULL,
    `siteId` INTEGER NULL,
    `fromDate` DATE NOT NULL,
    `toDate` DATE NULL,
    `movedBy` VARCHAR(80) NOT NULL,

    INDEX `asset_assignment_assetId_idx`(`assetId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `field_definition` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `entity` ENUM('report', 'line', 'asset') NOT NULL,
    `label` VARCHAR(60) NOT NULL,
    `type` ENUM('text', 'number', 'date', 'choice', 'yesno') NOT NULL,
    `required` BOOLEAN NOT NULL DEFAULT false,
    `options` JSON NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `field_definition_entity_label_key`(`entity`, `label`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `issue_line` ADD CONSTRAINT `issue_line_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `asset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asset` ADD CONSTRAINT `asset_typeId_fkey` FOREIGN KEY (`typeId`) REFERENCES `list_item`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asset` ADD CONSTRAINT `asset_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asset` ADD CONSTRAINT `asset_statusId_fkey` FOREIGN KEY (`statusId`) REFERENCES `list_item`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asset_assignment` ADD CONSTRAINT `asset_assignment_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `asset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `asset_assignment` ADD CONSTRAINT `asset_assignment_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

