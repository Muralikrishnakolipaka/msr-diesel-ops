ALTER TABLE `app_setting` ADD COLUMN `entryFrom` VARCHAR(5) NOT NULL DEFAULT '', ADD COLUMN `entryTo` VARCHAR(5) NOT NULL DEFAULT '';

ALTER TABLE `daily_report` ADD COLUMN `submitLat` DECIMAL(9, 6) NULL, ADD COLUMN `submitLng` DECIMAL(9, 6) NULL, ADD COLUMN `submitAccuracy` INTEGER NULL;

CREATE TABLE `change_request` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `siteId` INTEGER NOT NULL,
    `reportDate` DATE NOT NULL,
    `status` ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    `reason` VARCHAR(300) NOT NULL,
    `payload` JSON NOT NULL,
    `requestedBy` VARCHAR(36) NOT NULL,
    `requestedByName` VARCHAR(80) NOT NULL,
    `lat` DECIMAL(9, 6) NULL,
    `lng` DECIMAL(9, 6) NULL,
    `accuracy` INTEGER NULL,
    `decidedByName` VARCHAR(80) NULL,
    `decidedAt` DATETIME(3) NULL,
    `decisionNote` VARCHAR(300) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `change_request_siteId_reportDate_idx`(`siteId`, `reportDate`),
    INDEX `change_request_status_idx`(`status`),
    PRIMARY KEY (`id`),
    CONSTRAINT `change_request_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
