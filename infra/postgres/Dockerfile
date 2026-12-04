# PostgreSQL 17 (Percona distribution) with pg_tde: Transparent Data Encryption of tables,
# indexes and WAL on disk, plus TLS 1.3-only client connections.
FROM percona/percona-distribution-postgresql:19
USER root
# Keyring lives in its own volume; keep a backup of it OUTSIDE the server — without it the data can't be read.
RUN mkdir -p /keyring /etc/pg && chown postgres:postgres /keyring && chmod 700 /keyring
COPY --chown=postgres:postgres pg_hba.conf /etc/pg/pg_hba.conf
COPY --chown=postgres:postgres 10-tde.sh /docker-entrypoint-initdb.d/10-tde.sh
USER 26
