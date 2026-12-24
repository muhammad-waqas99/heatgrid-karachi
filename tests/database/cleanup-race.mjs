import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

const psql = process.env.HEATGRID_TEST_PSQL;
const port = process.env.HEATGRID_TEST_PG_PORT;
assert.ok(psql && /^\d+$/.test(port ?? ""), "Set HEATGRID_TEST_PSQL and HEATGRID_TEST_PG_PORT");

function connect(applicationName) {
  const child = spawn(psql, [
    "-X", "-qAt", "-w", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose",
    "-h", "127.0.0.1", "-p", port, "-U", "postgres", "-d", "heatgrid_cleanup_test",
  ], { env: { ...process.env, PGAPPNAME: applicationName }, windowsHide: true });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (data) => { stdout += data; });
  child.stderr.setEncoding("utf8").on("data", (data) => { stderr += data; });
  const completed = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout, stderr }));
  });
  return { child, completed };
}

async function execute(sql) {
  const { child, completed } = connect("heatgrid-race-control");
  child.stdin.end(sql);
  const result = await completed;
  assert.equal(result.code, 0, result.stderr);
  return result.stdout.trim();
}

const firstCitizen = randomUUID();
const secondCitizen = randomUUID();
const admin = randomUUID();
const report = randomUUID();
const event = randomUUID();
const secondApp = `heatgrid-race-${event}`;

function joinAs(citizenId) {
  return `
    set local role authenticated;
    select set_config('request.jwt.claims', '{"sub":"${citizenId}"}', true);
    select state || ':' || joined_count from public.set_participation('${event}', 'join');
  `;
}

await execute(`
  begin;
  insert into auth.users (id) values ('${firstCitizen}'), ('${secondCitizen}'), ('${admin}');
  insert into public.profiles (user_id, role) values
    ('${firstCitizen}', 'citizen'), ('${secondCitizen}', 'citizen'), ('${admin}', 'admin');
  insert into public.waste_reports
    (id, reporter_id, category, severity, description, lat, lng, public_lat, public_lng, status, version)
  values ('${report}', '${firstCitizen}', 'illegal_dumping', 'low', 'Public path', 24.86, 67.03, 24.86, 67.03, 'scheduled', 3);
  insert into public.cleanup_events
    (id, report_id, organizer_id, title, venue, lat, lng, starts_at, ends_at, capacity)
  values ('${event}', '${report}', '${admin}', 'Race test', 'Public entrance', 24.86, 67.03,
    now() + interval '1 day', now() + interval '2 days', 1);
  commit;
`);

const first = connect("heatgrid-race-first");
let second;
try {
  const lines = createInterface({ input: first.child.stdout });
  first.child.stdin.write(`begin; ${joinAs(firstCitizen)}\n`);
  const held = (async () => {
    for await (const line of lines) {
      if (line === "joined:1") return;
    }
    throw new Error("The first transaction never reserved the slot");
  })();
  const firstTimeout = new AbortController();
  try {
    await Promise.race([
      held,
      delay(6000, null, { signal: firstTimeout.signal }).then(() => { throw new Error("First join timed out"); }),
    ]);
  } finally {
    firstTimeout.abort();
  }

  second = connect(secondApp);
  second.child.stdin.end(`begin; set local statement_timeout = '12s'; ${joinAs(secondCitizen)} commit;\n`);
  const deadline = Date.now() + 6_000;
  let blocked = false;
  while (!blocked && Date.now() < deadline) {
    blocked = await execute(`select exists(
      select 1 from pg_stat_activity where application_name = '${secondApp}' and wait_event_type = 'Lock'
    );`) === "t";
    if (!blocked) await delay(50);
  }
  assert.equal(blocked, true, "The competing join must wait on the event lock");

  first.child.stdin.end("commit;\n");
  const [winner, loser] = await Promise.all([first.completed, second.completed]);
  assert.equal(winner.code, 0, winner.stderr);
  assert.notEqual(loser.code, 0);
  assert.match(loser.stderr, /PT409: This cleanup is full/);
  assert.equal(await execute(`select user_id from public.cleanup_participants where event_id = '${event}' and state = 'joined';`), firstCitizen);
  console.log("Passed two-session last-slot race. One reservation committed and the competing transaction returned PT409.");
} finally {
  for (const connection of [first, second]) {
    if (connection && connection.child.exitCode === null) connection.child.kill();
  }
  await Promise.allSettled([first.completed, second?.completed]);
  await execute(`
    begin;
    delete from public.cleanup_participants where event_id = '${event}';
    delete from public.cleanup_events where id = '${event}';
    delete from public.waste_reports where id = '${report}';
    delete from auth.users where id in ('${firstCitizen}', '${secondCitizen}', '${admin}');
    commit;
  `);
}
