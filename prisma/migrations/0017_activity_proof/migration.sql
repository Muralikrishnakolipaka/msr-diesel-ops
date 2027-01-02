-- Where each change came from, and what it was about, kept as they were at the time. Older entries stay as written.
ALTER TABLE `audit_log`
  ADD COLUMN `subjectName` VARCHAR(200) NULL,
  ADD COLUMN `address` VARCHAR(64) NULL,
  ADD COLUMN `device` VARCHAR(60) NULL;

-- One link per entry, each built on the link before it. No foreign key: a link must outlive a deleted entry to show it is gone.
CREATE TABLE `audit_seal` (
  `seq` BIGINT NOT NULL,
  `auditId` BIGINT NOT NULL,
  `previousHash` CHAR(64) NOT NULL,
  `hash` CHAR(64) NOT NULL,
  `sealedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`seq`),
  UNIQUE INDEX `audit_seal_auditId_key`(`auditId`),
  INDEX `audit_seal_hash_idx`(`hash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
