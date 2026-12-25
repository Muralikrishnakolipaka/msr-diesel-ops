-- CreateTable
CREATE TABLE `backup_destination` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` ENUM('s3', 'gdrive') NOT NULL,
    `config` JSON NOT NULL,
    `secret` TEXT NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `backup_destination_kind_key`(`kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `backup_plan` (
    `id` INTEGER NOT NULL,
    `time` VARCHAR(5) NOT NULL,
    `keepDaily` INTEGER NOT NULL,
    `keepMonthly` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `backup_run` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `trigger` ENUM('schedule', 'manual') NOT NULL,
    `requestedBy` VARCHAR(80) NOT NULL,
    `status` ENUM('queued', 'running', 'succeeded', 'failed') NOT NULL DEFAULT 'queued',
    `queuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `startedAt` DATETIME(3) NULL,
    `finishedAt` DATETIME(3) NULL,
    `bytes` INTEGER NULL,
    `sha256` VARCHAR(64) NULL,
    `error` VARCHAR(1000) NULL,

    INDEX `backup_run_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `backup_upload` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `runId` INTEGER NOT NULL,
    `destination` ENUM('s3', 'gdrive') NOT NULL,
    `status` ENUM('queued', 'running', 'succeeded', 'failed') NOT NULL,
    `objectName` VARCHAR(120) NOT NULL,
    `error` VARCHAR(300) NULL,
    `verifiedAt` DATETIME(3) NULL,
    `removedAt` DATETIME(3) NULL,

    INDEX `backup_upload_runId_idx`(`runId`),
    INDEX `backup_upload_destination_status_removedAt_idx`(`destination`, `status`, `removedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `backup_upload` ADD CONSTRAINT `backup_upload_runId_fkey` FOREIGN KEY (`runId`) REFERENCES `backup_run`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

