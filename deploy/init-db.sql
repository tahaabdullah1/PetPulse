-- Runs once on first Postgres start: n8n gets its own database.
-- (Chatwoot uses the default POSTGRES_DB=chatwoot database.)
CREATE DATABASE n8n;
