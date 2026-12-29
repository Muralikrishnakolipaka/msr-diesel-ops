-- Preserve existing rows; only new vehicle and crusher-group metadata is added.
ALTER TABLE `issue_line`
  ADD COLUMN `manualVehicleName` VARCHAR(80) NULL,
  ADD COLUMN `crusherGroup` VARCHAR(80) NULL,
  ADD COLUMN `crusherRole` ENUM('fuel', 'jaw', 'cone', 'screen') NULL,
  MODIFY COLUMN `meterKey` VARCHAR(128) NOT NULL;
