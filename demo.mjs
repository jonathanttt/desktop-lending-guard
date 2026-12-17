import { evaluate } from "./guard.mjs";
const job = { mib: 4096, writeMiB: 0, watts: 60, seconds: 300 };
const idle = {
  zone: "Asia/Taipei",
  consent: true,
  interactive: false,
  idleSec: 600,
  gpuPct: 8,
  ac: true,
  diskHealthy: true,
  availableMiB: 8192,
  writeBudgetMiB: 100,
  energyBudgetWh: 10,
};
const start = Date.parse("2026-01-01T12:00:00Z");
const changes = [{}, {}, {}, { interactive: true }, {}, { ac: false }, {}, {}, {}];
let previous;
for (const [i, changed] of changes.entries()) {
  const at = start + i * 5000;
  previous = evaluate({ ...idle, ...changed, at }, job, at, previous);
  console.log(i * 5, previous.action, previous.reason);
}
