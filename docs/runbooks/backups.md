# Backups and restore

`dc` below means `docker compose --env-file .env.production -f compose.prod.yaml`.

The worker dumps the database daily (and on "Back up now"), compresses it, encrypts it with `age`, uploads it to each destination and reads it back to check it.

## Try it on your own computer
1. `./scripts/backup-key.sh` makes the key, saves it in `~/msr-backup-key.txt` and restarts the app.
2. Open **Backups** at `http://localhost:3000`, then follow the Google Drive steps below with the redirect address `http://localhost:3000/backups/drive/callback`.

## Set up
1. **Make the key on your own computer, not the server:**
   `docker run --rm node:24-slim sh -c 'apt-get update -qq >/dev/null && apt-get install -y -qq age >/dev/null 2>&1 && age-keygen' > msr-backup-key.txt`
2. Store `msr-backup-key.txt` in two safe places off the server (a password manager and a printed or USB copy). **Without it no backup can ever be read.**
3. Put the line after `# public key:` (starts `age1`) in `.env.production` as `BACKUP_PUBLIC_KEY`. Keep `BACKUP_SECRET_KEY` there too; it protects the stored storage passwords.
4. `dc up -d --build`

Kept: every backup from the last 48 hours, then the last one of each day and of each month, as set on the screen.
5. In the app, open **Backups** and add at least one destination.

### S3-compatible storage
Create a private bucket, and an access key allowed only to put, get and delete objects in it. Turn on the bucket's versioning or object lock if it has one: the app's key can delete, so this is what protects old copies if the server is taken over.

### Google Drive
1. In Google Cloud Console: create a project, enable the Google Drive API, and set up the consent screen.
2. Create an OAuth client of type *Web application* with redirect address `https://<domain>/backups/drive/callback`.
3. **Publish the app** (status "In production"). Left in "Testing", Google cancels the permission after 7 days.
4. In the app, save the client id and secret, then press **Connect Google Drive**.

The app asks only for `drive.file`: it can see the files it created and nothing else.

## Check it works
Press **Back up now**. Within a minute History shows "Good" and the file is in each destination. Then do the restore drill below. Repeat it every few months.

## Restore drill (does not touch live data)
On your own computer, in this repository, with `./scripts/dev.sh` run once. Download a backup file from the bucket or Drive into an empty folder together with the key file, then:

```
docker compose exec mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "CREATE DATABASE msr_drill; GRANT ALL ON msr_drill.* TO msr_migrate@\"%\""'
docker compose run --rm --no-deps -v /path/to/folder:/restore:ro web sh -c 'MIGRATE_DATABASE_URL="mysql://msr_migrate:$MYSQL_MIGRATE_PASSWORD@mysql:3306/msr_drill" sh scripts/restore.sh /restore/<file> /restore/msr-backup-key.txt'
```

Count the rows you expect, then `DROP DATABASE msr_drill`.

## Restore the live system
This replaces everything with the backup. Anything entered after it was made is lost.

1. `dc stop web worker`
2. Copy the backup file and the key into a folder on the server.
3. `dc run --rm -v /path/to/folder:/restore:ro setup sh scripts/restore.sh /restore/<file> /restore/msr-backup-key.txt`
4. `dc up -d` (this applies any newer migrations and grants)
5. **Delete the key from the server.**
6. Everyone signs in again.

On a new server, do the steps in `deploy.md` first, then this.

## When the warning shows
| Message | Look at |
|---|---|
| Backups are not set up | No destination is switched on |
| The last backup failed | The reason is in History |
| More than 26 hours old | `dc ps worker`, then `dc logs worker --since 24h` |
