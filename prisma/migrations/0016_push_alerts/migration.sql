-- A device belongs to a sign-in: ending the session, by any route, ends its alerts.
CREATE TABLE `push_device` (
  `sessionId` VARCHAR(64) NOT NULL,
  `endpointHash` CHAR(64) NOT NULL,
  `endpoint` TEXT NOT NULL,
  `p256dh` VARCHAR(120) NOT NULL,
  `auth` VARCHAR(40) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`sessionId`),
  UNIQUE INDEX `push_device_endpointHash_key`(`endpointHash`),
  CONSTRAINT `push_device_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `session`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Added empty first, so notifications from before this update are never sent to a phone.
ALTER TABLE `payment_notification` ADD COLUMN `alertDueAt` DATETIME(3) NULL;
ALTER TABLE `payment_notification`
  MODIFY COLUMN `alertDueAt` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD INDEX `payment_notification_alertDueAt_idx`(`alertDueAt`);
