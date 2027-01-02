-- Keep every existing material request and purchase; only explicitly deleted records are archived.
-- MySQL unique indexes permit multiple NULL keys, allowing a corrected replacement request.
ALTER TABLE `indent_item`
  MODIFY COLUMN `requestKey` CHAR(64) NULL,
  ADD COLUMN `deletedAt` DATETIME(3) NULL,
  ADD CONSTRAINT `indent_active_request_key` CHECK (
    (`deletedAt` IS NULL AND `requestKey` IS NOT NULL) OR
    (`deletedAt` IS NOT NULL AND `requestKey` IS NULL)
  );
