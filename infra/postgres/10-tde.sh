#!/bin/bash
# First start only: turn on Transparent Data Encryption for the hub database.
set -euo pipefail
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
CREATE EXTENSION IF NOT EXISTS pg_tde;
SELECT pg_tde_add_global_key_provider_file('hub-keyring', '/keyring/pg_tde.per');
-- Principal key for table data of every database (default) …
SELECT pg_tde_create_key_using_global_key_provider('hub-data-key', 'hub-keyring');
SELECT pg_tde_set_default_key_using_global_key_provider('hub-data-key', 'hub-keyring');
-- … and a server key for the write-ahead log.
SELECT pg_tde_create_key_using_global_key_provider('hub-wal-key', 'hub-keyring');
SELECT pg_tde_set_server_key_using_global_key_provider('hub-wal-key', 'hub-keyring');
-- Every table Prisma creates in this database is encrypted on disk.
ALTER DATABASE "$POSTGRES_DB" SET default_table_access_method = 'tde_heap';
ALTER SYSTEM SET pg_tde.wal_encrypt = on;
SQL
echo "pg_tde: encryption enabled for database $POSTGRES_DB"
