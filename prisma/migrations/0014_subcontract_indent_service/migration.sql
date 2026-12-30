-- Additive only: existing payments keep an unknown subcontract.
ALTER TABLE `payment`
  ADD COLUMN `subcontract` ENUM('MSR','SMR','Balaji','Rockteck') NULL,
  ADD COLUMN `invoiceRemoved` BOOLEAN NOT NULL DEFAULT false,
  ADD INDEX `payment_subcontract_siteId_idx`(`subcontract`, `siteId`);

CREATE TABLE `indent_item` (
  `id` CHAR(36) NOT NULL,
  `requestDate` DATE NOT NULL,
  `siteId` INTEGER NOT NULL,
  `description` VARCHAR(250) NOT NULL,
  `descriptionKey` VARCHAR(250) NOT NULL,
  `uom` ENUM('No','L','Set') NOT NULL,
  `quantity` DECIMAL(14,3) NOT NULL,
  `supplier` VARCHAR(120) NOT NULL,
  `requestKey` CHAR(64) NOT NULL,
  `createdBy` VARCHAR(36) NOT NULL,
  `createdByName` VARCHAR(80) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `purchaseDate` DATE NULL,
  `purchaseSupplier` VARCHAR(120) NULL,
  `confirmedBy` VARCHAR(36) NULL,
  `confirmedByName` VARCHAR(80) NULL,
  `confirmedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `indent_item_requestKey_key`(`requestKey`),
  INDEX `indent_item_siteId_requestDate_idx`(`siteId`,`requestDate`),
  INDEX `indent_item_descriptionKey_purchaseDate_idx`(`descriptionKey`,`purchaseDate`),
  INDEX `indent_item_supplier_idx`(`supplier`),
  CONSTRAINT `indent_item_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `indent_positive_quantity` CHECK (`quantity` > 0),
  CONSTRAINT `indent_purchase_date` CHECK (`purchaseDate` IS NULL OR `purchaseDate` >= `requestDate`),
  CONSTRAINT `indent_confirmed_purchase` CHECK ((`purchaseDate` IS NULL AND `confirmedAt` IS NULL AND `confirmedBy` IS NULL AND `purchaseSupplier` IS NULL) OR (`purchaseDate` IS NOT NULL AND `confirmedAt` IS NOT NULL AND `confirmedBy` IS NOT NULL AND `purchaseSupplier` IS NOT NULL AND CHAR_LENGTH(TRIM(`purchaseSupplier`)) > 0))
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `service_record` (
  `id` CHAR(36) NOT NULL,
  `serviceDate` DATE NOT NULL,
  `siteId` INTEGER NOT NULL,
  `assetId` INTEGER NOT NULL,
  `machineType` VARCHAR(60) NOT NULL,
  `registration` VARCHAR(40) NOT NULL,
  `vehicleName` VARCHAR(300) NOT NULL,
  `meterUnit` ENUM('hours','km') NOT NULL,
  `reading` DECIMAL(14,3) NOT NULL,
  `filename` VARCHAR(180) NOT NULL,
  `contentType` VARCHAR(40) NOT NULL,
  `size` INTEGER NOT NULL,
  `sha256` CHAR(64) NOT NULL,
  `bytes` MEDIUMBLOB NOT NULL,
  `createdBy` VARCHAR(36) NOT NULL,
  `createdByName` VARCHAR(80) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `service_record_assetId_serviceDate_meterUnit_reading_key`(`assetId`,`serviceDate`,`meterUnit`,`reading`),
  INDEX `service_record_siteId_serviceDate_idx`(`siteId`,`serviceDate`),
  INDEX `service_record_machineType_serviceDate_idx`(`machineType`,`serviceDate`),
  CONSTRAINT `service_record_siteId_fkey` FOREIGN KEY (`siteId`) REFERENCES `site`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `service_record_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `asset`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `service_reading_nonnegative` CHECK (`reading` >= 0),
  CONSTRAINT `service_invoice_size` CHECK (`size` > 0 AND `size` <= 5242880 AND OCTET_LENGTH(`bytes`) = `size`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- New permissions for previously seeded roles, without modifying any existing permissions.
INSERT IGNORE INTO `role_permission` (`roleId`,`permission`)
SELECT r.id,p.permission FROM `role` r CROSS JOIN (
  SELECT 'indent.view' AS permission UNION ALL SELECT 'indent.create' UNION ALL SELECT 'indent.confirm'
  UNION ALL SELECT 'indent.export' UNION ALL SELECT 'service.view' UNION ALL SELECT 'service.create' UNION ALL SELECT 'service.export'
) p
WHERE r.isSystem = TRUE AND (
  r.name = 'Administrator'
  OR (r.name = 'Site manager' AND p.permission IN ('indent.view','indent.create','indent.export','service.view','service.create','service.export'))
  OR (r.name = 'Office checker' AND p.permission IN ('indent.view','indent.confirm','indent.export','service.view','service.export'))
  OR (r.name = 'Viewer' AND p.permission IN ('indent.view','indent.export','service.view','service.export'))
);
