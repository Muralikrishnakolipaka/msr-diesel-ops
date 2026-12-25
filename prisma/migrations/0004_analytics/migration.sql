-- CreateTable
CREATE TABLE `chart` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,
    `definition` JSON NOT NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `createdBy` VARCHAR(80) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `chart_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dashboard` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,

    UNIQUE INDEX `dashboard_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dashboard_chart` (
    `dashboardId` INTEGER NOT NULL,
    `chartId` INTEGER NOT NULL,
    `position` INTEGER NOT NULL,

    PRIMARY KEY (`dashboardId`, `chartId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dashboard_role` (
    `dashboardId` INTEGER NOT NULL,
    `roleId` INTEGER NOT NULL,

    PRIMARY KEY (`dashboardId`, `roleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `dashboard_chart` ADD CONSTRAINT `dashboard_chart_dashboardId_fkey` FOREIGN KEY (`dashboardId`) REFERENCES `dashboard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dashboard_chart` ADD CONSTRAINT `dashboard_chart_chartId_fkey` FOREIGN KEY (`chartId`) REFERENCES `chart`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dashboard_role` ADD CONSTRAINT `dashboard_role_dashboardId_fkey` FOREIGN KEY (`dashboardId`) REFERENCES `dashboard`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dashboard_role` ADD CONSTRAINT `dashboard_role_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `role`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

