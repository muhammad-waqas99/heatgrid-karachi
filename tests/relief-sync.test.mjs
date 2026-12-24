import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { setTimeout } from "node:timers/promises";

const backend = new URL("../lib/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(backend) && specifier.startsWith(".") && !/\.\w+$/.test(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

function testTransport() {
  const requests = [];
  const events = {};
  const transport = {
    getRelief: (signal) => new Promise((resolve) => requests.push({ resolve, signal })),
    getWeather: async () => ({ ok: false, error: { code: "provider_unavailable", status: 503, message: "Unavailable" } }),
    connect: (onStatus, onChange) => {
      events.status = onStatus;
      events.change = onChange;
      return () => { events.closed = true; };
    },
  };
  const host = {
    online: () => true,
    visible: () => true,
    listen: () => () => {},
  };
  return { requests, events, transport, host };
}

const payload = (name) => ({ ok: true, data: { stations: [{ name }], asOf: new Date().toISOString() } });

test("Realtime coalesces changes and ignores a response started before reconnect", async () => {
  const { createReliefStore } = await import("../lib/relief-store.ts");
  const { requests, events, transport, host } = testTransport();
  const store = createReliefStore(transport, host);
  const stop = store.subscribe(() => {});
  try {
    assert.equal(requests.length, 1);
    events.status("connected");
    assert.equal(requests.length, 2);
    assert.equal(requests[0].signal.aborted, true);
    requests[1].resolve(payload("current"));
    await setTimeout(0);
    requests[0].resolve(payload("old"));
    await setTimeout(0);
    assert.equal(store.getSnapshot().relief.data.stations[0].name, "current");
    assert.equal(store.getSnapshot().sync.connection, "connected");

    events.change();
    events.change();
    assert.equal(requests.length, 2);
    await setTimeout(270);
    assert.equal(requests.length, 3);
    requests[2].resolve(payload("confirmed"));
    await setTimeout(0);
    assert.equal(store.getSnapshot().relief.data.stations[0].name, "confirmed");
  } finally {
    stop();
  }
  assert.equal(events.closed, true);
});

test("a failed refresh preserves the last snapshot without advancing sync time", async () => {
  const { createReliefStore } = await import("../lib/relief-store.ts");
  const { requests, events, transport, host } = testTransport();
  const store = createReliefStore(transport, host);
  const stop = store.subscribe(() => {});
  try {
    requests[0].resolve(payload("last known"));
    await setTimeout(0);
    const lastSync = store.getSnapshot().sync.lastSyncedAt;

    events.status("polling");
    const refresh = store.refresh();
    requests[1].resolve({ ok: false, error: { code: "provider_unavailable", status: 503, message: "Unavailable" } });
    await refresh;
    assert.equal(store.getSnapshot().sync.connection, "polling");
    assert.equal(store.getSnapshot().sync.lastSyncedAt, lastSync);
    assert.equal(store.getSnapshot().relief.status, "error");
    assert.equal(store.getSnapshot().relief.data.stations[0].name, "last known");
  } finally {
    stop();
  }
});
