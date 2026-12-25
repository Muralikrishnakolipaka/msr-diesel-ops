#!/bin/sh
# Runs once, on an empty data directory. Table grants for msr_app follow migrations (scripts/db-grants.ts).
mysql -uroot -p"$MYSQL_ROOT_PASSWORD" <<SQL
CREATE DATABASE IF NOT EXISTS msr;
CREATE DATABASE IF NOT EXISTS msr_test;
CREATE USER 'msr_migrate'@'%' IDENTIFIED BY '$MYSQL_MIGRATE_PASSWORD';
CREATE USER 'msr_app'@'%' IDENTIFIED BY '$MYSQL_APP_PASSWORD';
GRANT ALL PRIVILEGES ON msr.* TO 'msr_migrate'@'%' WITH GRANT OPTION;
GRANT ALL PRIVILEGES ON msr_test.* TO 'msr_migrate'@'%' WITH GRANT OPTION;
SQL
