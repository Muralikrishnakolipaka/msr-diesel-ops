-- Preserve references from payments and historical reports when an account is removed.
ALTER TABLE `user` ADD COLUMN `deletedAt` DATETIME(3) NULL;
