# Desktop Lending Guard

**Compute Lab 02 / 09** · [Open demo](https://jonathanttt.github.io/desktop-lending-guard/) · [All labs](https://github.com/jonathanttt/compute-lab-integration#lab-directory) · [← 01 RTT replay](https://github.com/jonathanttt/rtt-replay-lab) · [03 Stage reservations →](https://github.com/jonathanttt/stage-gang-lab)

When should a shared PC stop accepting jobs?

### Guided replay

Watch the host move through idle checks, permission to lend, and a request to yield. Compare returning to the desktop with unplugging the charger. A preflight snapshot supplies capacity only. No real work is evicted.

Choose a scenario above the animation. Pause, jump to a numbered step, or replay the sequence. Detailed controls remain below. With reduced motion enabled, the lesson opens on its result and plays only on request.

**[Open the interactive demo ↗](https://jonathanttt.github.io/desktop-lending-guard/)** · Runs locally in your browser using the same model as the CLI. No setup required.

When can another workload borrow this PC? A dependency-free policy engine for one proposed job per host. Use Node.js 22.

## Replay a local GPU snapshot

In the [integrated lab](https://jonathanttt.github.io/compute-lab-integration/), run [preflight.mjs](https://github.com/jonathanttt/compute-lab-integration/blob/main/preflight.mjs) on the PC with `node preflight.mjs --out host.json`. Open this demo and choose the JSON under **用自己的 GPU 容量重跑**. The file stays in your browser. The same free-memory sample applies across all ticks. A 4 GiB job needs 6 GiB free after including 2 GiB of headroom. A failed driver check or malformed report blocks lending until cleared or replaced. Power, activity, GPU load and consent remain simulated. A historical snapshot cannot authorize a live job.

```sh
node demo.mjs
node --test
```

The demo replays synthetic signals every five seconds. A quiet desktop becomes available at 10 s. Video activity vetoes it at 15 s despite idle keyboard input. Unplugging at 25 s resets eligibility until 40 s.

Call `evaluate(snapshot, job, nowMs, previousDecision, policyOverrides)` on each tick and on activity changes. See `demo.mjs` for fields. Use a separate state for every host and job. ALLOW permits admission while current, DRAIN asks an existing borrower to yield on transition, HOLD blocks admission. An executor must latch the drain until resources are actually released. A separate local watchdog must enforce expiry when polling stops.

The example policy allows 19:00–08:00 local time, checks every tick, reserves 2048 MiB, caps incremental power at 100 W and charges watts × seconds / 3600 against a Wh budget. These are configurable demo values. Long jobs may be interrupted at the end of the window. Checkpoint or separately enforce finish-before-close for noninterruptible work. Write budget is an operator input in MiB. Cached weights can avoid a download. Counting all reads as wear would penalize cache hits.

## What to validate on real desktops

* Collect a consented, aggregate busy flag across sessions. [GetLastInputInfo](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getlastinputinfo) is session scoped. Test RDP, full-screen playback and lost agents. Avoid uploading window titles.
* Verify per-engine load and use a conservative incremental memory allowance. [DXGI](https://learn.microsoft.com/en-us/windows/win32/api/dxgi1_4/ns-dxgi1_4-dxgi_query_video_memory_info) budgets are process scoped. No GPU is physically reserved here.
* Measure incremental power against an idle baseline. AC status does not measure watts. Track host writes separately from [NVMe wear estimates](https://learn.microsoft.com/en-us/windows/win32/api/nvme/ns-nvme-nvme_health_info_log).

The engine consumes supplied observations. It does not read hardware, stop processes, deduct shared budgets or arbitrate simultaneous jobs. Compare local veto and resume policies with [HTCondor](https://htcondor.readthedocs.io/en/main/admin-manual/ep-policy-configuration.html).
