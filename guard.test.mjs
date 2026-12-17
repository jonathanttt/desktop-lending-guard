import { evaluate } from "./guard.mjs";
import test from "node:test";
import assert from "node:assert/strict";
const at = Date.parse("2026-01-01T12:00:00Z");
const s = {
  at,
  zone: "Asia/Taipei",
  consent: true,
  interactive: false,
  idleSec: 600,
  gpuPct: 12,
  ac: true,
  diskHealthy: true,
  availableMiB: 8192,
  writeBudgetMiB: 100,
  energyBudgetWh: 10,
};
const j = { mib: 4096, writeMiB: 0, watts: 60, seconds: 300 };
function step(offset, prev, patch = {}) {
  return evaluate({ ...s, at: at + offset, ...patch }, j, at + offset, prev);
}
const ready = step(10000, step(5000, step(0)));
test("requires continuous quiet observations", () => {
  assert.equal(ready.action, "ALLOW");
  assert.equal(step(20000, ready).action, "DRAIN");
  assert.equal(step(20000, step(0)).action, "HOLD");
});
test("video with no keyboard activity vetoes lending", () => {
  const busy = step(11000, ready, { interactive: true });
  assert.equal(busy.action, "DRAIN");
  assert.equal(step(12000, busy).action, "HOLD");
});
test("polling a cached observation cannot hide a sample gap", () => {
  const cached = step(5000, step(0), { at });
  assert.equal(step(10000, cached).action, "HOLD");
});
test("unknown, stale or revoked data fails closed", () => {
  for (const patch of [
    { ac: null },
    { at },
    { at: at + 20000 },
    { gpuPct: NaN },
    { interactive: undefined },
    { consent: false },
    { zone: "xyz" },
    { diskHealthy: null },
    { availableMiB: 4096 },
  ])
    assert.equal(step(11000, ready, patch).action, "DRAIN");
});
test("time zone and overnight window including local DST", () => {
  assert.equal(step(0, {}, { zone: "UTC" }).reason, "HOURS");
  const check = (str) => {
    const t = Date.parse(str);
    return evaluate({ ...s, at: t, zone: "America/New_York" }, j, t).reason;
  };
  assert.equal(check("2026-01-01T12:00:00Z"), "QUIET_PERIOD");
  assert.equal(check("2026-07-01T12:00:00Z"), "HOURS");
});
test("cached weights, incremental energy and write budgets", () => {
  assert.equal(evaluate(s, { ...j, writeMiB: 101 }, at).reason, "WRITE_BUDGET");
  assert.equal(evaluate(s, { ...j, seconds: 601 }, at).reason, "ENERGY");
  assert.equal(evaluate({ ...s, writeBudgetMiB: 0 }, j, at).reason, "QUIET_PERIOD");
});
