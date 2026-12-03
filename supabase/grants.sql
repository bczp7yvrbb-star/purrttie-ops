-- Purrttie Ops: let the app's server key read and write its tables.
-- Newer Supabase projects do not grant this automatically for tables made in the SQL Editor.
-- Safe to run any number of times.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
