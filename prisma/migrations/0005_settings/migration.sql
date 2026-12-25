-- CreateTable
CREATE TABLE `app_setting` (
    `id` INTEGER NOT NULL,
    `companyName` VARCHAR(80) NOT NULL,
    `lockDays` INTEGER NOT NULL,
    `warningDays` INTEGER NOT NULL,
    `leadDays` INTEGER NOT NULL,
    `unusualPercent` INTEGER NOT NULL,
    `logo` MEDIUMBLOB NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

