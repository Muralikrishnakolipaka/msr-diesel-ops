-- Existing lines have unknown ownership. Do not guess or rewrite historical values.
ALTER TABLE `issue_line` ADD COLUMN `ownershipType` ENUM('own', 'hire') NULL;
