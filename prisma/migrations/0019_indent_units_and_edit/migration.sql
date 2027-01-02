-- Append enum members: existing values, order, request IDs and purchase details stay intact.
-- Existing requests start at revision zero for optimistic concurrency control.
ALTER TABLE `indent_item`
  MODIFY COLUMN `uom` ENUM('No','L','Set','Barrel','Mtr') NOT NULL,
  ADD COLUMN `revision` INTEGER NOT NULL DEFAULT 0;
