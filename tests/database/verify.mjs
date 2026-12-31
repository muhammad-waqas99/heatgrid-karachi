import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const enginePath = process.env.HEATGRID_PGLITE_MODULE;
if (!enginePath) throw new Error("Set HEATGRID_PGLITE_MODULE to the installed PGlite dist/index.js path");

const { PGlite } = await import(pathToFileURL(enginePath).href);
const database = new PGlite();

try {
  await database.exec(`
    create role service_role nologin; create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    create schema realtime;
    create table realtime.test_broadcasts (payload jsonb, event text, topic text, private boolean);
    create function realtime.send(payload jsonb, event text, topic text, private boolean)
    returns void language sql
    as $$ insert into realtime.test_broadcasts values ($1, $2, $3, $4) $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (created_at timestamptz default now(), id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb, user_metadata jsonb, unique(bucket_id, name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, delete on storage.objects to anon, authenticated;
    create publication supabase_realtime;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  const migrationDir = new URL("../../supabase/migrations/", import.meta.url);
  const migrationFiles = (await readdir(migrationDir)).filter((name) => name.endsWith(".sql")).sort();
  if (migrationFiles.length === 0) throw new Error("The V3 migrations are missing");
  for (const name of migrationFiles) {
    await database.exec(await readFile(new URL(name, migrationDir), "utf8"));
    console.log(`Applied ${name}`);
  }

  if (process.env.HEATGRID_CIVIC_BROWSER === "1") await (await import("./civic-browser.mjs")).testBrowser(database);
  const suites = (await readdir(new URL(".", import.meta.url))).filter((name) => (name.endsWith(".sql") && name !== "public-reads.sql")).sort();
  for (const name of suites) {
    await database.exec(await readFile(new URL(name, import.meta.url), "utf8"));
    console.log(`Passed ${name}`);
  }

  const seed = await readFile(new URL("../../supabase/seed.sql", import.meta.url), "utf8");
  await database.exec(`
insert into auth.users (id) values
  ('82000000-0000-4000-8000-000000000001'),
  ('82000000-0000-4000-8000-000000000002'),
  ('82000000-0000-4000-8000-000000000003');

select set_config('heatgrid.demo_citizen_id', '82000000-0000-4000-8000-000000000001', false);
select set_config('heatgrid.demo_operator_id', '82000000-0000-4000-8000-000000000002', false);
select set_config('heatgrid.demo_admin_id', '82000000-0000-4000-8000-000000000003', false);
  `);
  await database.exec(seed);
  await database.exec(seed);
  const stockSeed = await readFile(new URL("../../supabase/seed-stock.sql", import.meta.url), "utf8");
  await database.exec(stockSeed);
  await database.exec(stockSeed);
  const publicReadSuite = "public-reads.sql";
  await database.exec(await readFile(new URL(publicReadSuite, import.meta.url), "utf8"));
  console.log(`Passed ${publicReadSuite}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await database.close();
}
