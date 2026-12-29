-- Opening, used and balance may be typed over the calculated figures; a line may say which shift it was.
ALTER TABLE `daily_report`
    ADD COLUMN `openingTyped` DECIMAL(14, 3) NULL,
    ADD COLUMN `usedTyped` DECIMAL(14, 3) NULL,
    ADD COLUMN `balanceTyped` DECIMAL(14, 3) NULL;

ALTER TABLE `issue_line` ADD COLUMN `shift` ENUM('day', 'night') NULL;

-- A typed balance need not agree with the other three; every other row still must.
ALTER TABLE `daily_report` DROP CHECK `daily_report_stock_check`;
ALTER TABLE `daily_report` ADD CONSTRAINT `daily_report_stock_check`
    CHECK (`received` >= 0 AND `used` >= 0 AND `opening` >= 0 AND `closing` >= 0
      AND (`balanceTyped` IS NOT NULL OR `closing` = `opening` + `received` + `adjustment` - `used`));
