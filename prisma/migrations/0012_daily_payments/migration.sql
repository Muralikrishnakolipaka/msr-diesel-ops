-- CreateTable
CREATE TABLE `payment_batch` (
    `id` CHAR(36) NOT NULL,
    `paymentDate` DATE NOT NULL,
    `createdById` VARCHAR(36) NOT NULL,
    `createdByName` VARCHAR(80) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `payment_batch_createdById_paymentDate_idx`(`createdById`, `paymentDate`),
    INDEX `payment_batch_paymentDate_idx`(`paymentDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment` (
    `id` CHAR(36) NOT NULL,
    `batchId` CHAR(36) NOT NULL,
    `position` INTEGER NOT NULL,
    `siteId` INTEGER NULL,
    `supplier` VARCHAR(120) NOT NULL,
    `amount` DECIMAL(14, 2) NULL,
    `purpose` VARCHAR(300) NOT NULL,
    `reference` VARCHAR(100) NOT NULL,
    `status` ENUM('draft', 'pending', 'approved', 'held', 'clarification') NOT NULL DEFAULT 'draft',
    `version` INTEGER NOT NULL DEFAULT 1,
    `directorRemarks` VARCHAR(1000) NOT NULL DEFAULT '',
    `submittedAt` DATETIME(3) NULL,
    `decidedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `payment_batchId_position_idx`(`batchId`, `position`),
    INDEX `payment_siteId_status_deletedAt_idx`(`siteId`, `status`, `deletedAt`),
    INDEX `payment_status_submittedAt_idx`(`status`, `submittedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_invoice` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `paymentId` CHAR(36) NOT NULL,
    `revision` INTEGER NOT NULL,
    `filename` VARCHAR(180) NOT NULL,
    `contentType` VARCHAR(40) NOT NULL,
    `size` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `bytes` MEDIUMBLOB NOT NULL,
    `uploadedBy` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `payment_invoice_paymentId_revision_key`(`paymentId`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_event` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `paymentId` CHAR(36) NOT NULL,
    `actorId` VARCHAR(36) NOT NULL,
    `actorName` VARCHAR(80) NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `fromStatus` ENUM('draft', 'pending', 'approved', 'held', 'clarification') NULL,
    `toStatus` ENUM('draft', 'pending', 'approved', 'held', 'clarification') NOT NULL,
    `remark` VARCHAR(1000) NOT NULL DEFAULT '',
    `before` JSON NULL,
    `after` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `payment_event_paymentId_id_idx`(`paymentId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_notification` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `paymentId` CHAR(36) NOT NULL,
    `recipientId` VARCHAR(36) NOT NULL,
    `message` VARCHAR(1100) NOT NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `payment_notification_recipientId_readAt_createdAt_idx`(`recipientId`, `readAt`, `createdAt`),
    INDEX `payment_notification_paymentId_idx`(`paymentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `payment_batch` ADD CONSTRAINT `payment_batch_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment` ADD CONSTRAINT `payment_batchId_fkey` FOREIGN KEY (`batchId`) REFERENCES `payment_batch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment` ADD CONSTRAINT `payment_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_invoice` ADD CONSTRAINT `payment_invoice_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_event` ADD CONSTRAINT `payment_event_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_notification` ADD CONSTRAINT `payment_notification_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_notification` ADD CONSTRAINT `payment_notification_recipientId_fkey` FOREIGN KEY (`recipientId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Money and status integrity: incomplete values are allowed only while saving a draft.
ALTER TABLE `payment` ADD CONSTRAINT `payment_amount_nonnegative` CHECK (`amount` IS NULL OR `amount` >= 0);
ALTER TABLE `payment` ADD CONSTRAINT `payment_submitted_complete` CHECK (`status` = 'draft' OR (`amount` IS NOT NULL AND `amount` > 0 AND CHAR_LENGTH(TRIM(`supplier`)) > 0 AND CHAR_LENGTH(TRIM(`purpose`)) > 0));
ALTER TABLE `payment_invoice` ADD CONSTRAINT `payment_invoice_size` CHECK (`size` BETWEEN 1 AND 5242880);
