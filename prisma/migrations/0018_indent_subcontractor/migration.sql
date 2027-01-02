-- Existing requests have unknown subcontractor; never infer MSR ownership.
ALTER TABLE `indent_item` ADD COLUMN `subcontract` ENUM('MSR', 'SMR', 'Balaji', 'Rockteck') NULL;
