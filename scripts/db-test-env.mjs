// Ambiente Supabase simulado para os testes de banco em PGlite (db-test e db-test-students).

/** O mínimo do ambiente Supabase que as migrations usam: papéis, auth (sessões e MFA), storage, Vault e pgcrypto. */
export const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, last_sign_in_at timestamptz);
  create table auth.sessions (id uuid primary key, user_id uuid not null, created_at timestamptz not null default now(), ip text, user_agent text);
  create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, status text not null);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  -- No Supabase vem do token; aqui, sem papel no token, vale o papel do "set role" do teste.
  create function auth.role() returns text language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', current_user::text)
  $$;
  create schema extensions;
  create schema vault;
  create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret, description from vault.secrets;
  create function vault.create_secret(new_secret text, new_name text default null, new_description text default '')
    returns uuid language sql as $$
    insert into vault.secrets (secret, name, description) values (new_secret, new_name, new_description) returning id
  $$;
  create schema net;
  create table net.requests (id bigserial primary key, url text, body jsonb, headers jsonb);
  create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds integer)
    returns bigint language sql as $$
    insert into net.requests (url, body, headers) values (url, body, headers) returning id
  $$;
  create schema realtime;
  create table realtime.messages (id bigserial primary key, topic text, payload jsonb);
  create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
  alter table realtime.messages enable row level security;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:greatest(cardinality(string_to_array(name, '/')) - 1, 0)]
  $$;
  alter table storage.objects enable row level security;
  -- As migrations coladas no SQL Editor se registram aqui (no projeto, o Supabase já cria a tabela).
  create schema supabase_migrations;
  create table supabase_migrations.schema_migrations (version text primary key, name text, statements text[]);
  grant usage on schema public, auth, storage to anon, authenticated;
  grant execute on function auth.uid(), auth.jwt(), auth.role() to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  -- Como nos projetos novos do Supabase: tabela nenhuma nasce liberada; o acesso vem da migration table_grants.
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;
