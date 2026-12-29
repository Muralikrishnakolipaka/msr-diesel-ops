-- Historical vehicle categories are unknown; keep them NULL.
ALTER TABLE `issue_line` ADD COLUMN `vehicleCategory` ENUM('own', 'hire') NULL;
