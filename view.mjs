import { evaluate } from './guard.mjs';
import { connectHostInput } from './host.mjs';
import { mount } from './walk.mjs';

const lab = document.querySelector('#lab');
const job = { mib: 4096, writeMiB: 0, watts: 60, seconds: 300 };
const base = {
  zone: 'Asia/Taipei', consent: true, interactive: false, idleSec: 600,
  gpuPct: 8, ac: true, diskHealthy: true, availableMiB: 8192,
  writeBudgetMiB: 100, energyBudgetWh: 10
};
const start = Date.parse('2026-01-01T12:00:00Z');
const initial = () => [{}, {}, {}, {interactive: true}, {}, {ac: false}, {}, {}, {}]
  .map(change => ({...base, ...change}));
let samples = initial();
let selected = 3;
let report = null;
const actions = { ALLOW: '允許接單', DRAIN: '停止接單，準備退讓', HOLD: '暫緩接單' };
const reasons = {
  READY: '已連續 10 秒符合條件，可接受背景推論。',
  UNKNOWN: 'GPU 狀態或容量無法確認，暫停外借。',
  MEMORY: '工作需 4 GiB，另保留 2 GiB。這張 GPU 的可用顯存不足。',
  FOREGROUND: '偵測到前景影片。即使鍵鼠已閒置，仍優先保留本機資源。',
  POWER: '目前使用電池，暫停外借資源。',
  GPU_BUSY: 'GPU 負載高於 35%，保留算力給本機。',
  QUIET_PERIOD: '條件已符合，等待連續 10 秒穩定後再接單。'
};
lab.innerHTML = `
<style>
  #lab .ALLOW{--tone:var(--green)}
  #lab .HOLD{--tone:var(--blue)}
  #lab .DRAIN{--tone:var(--orange)}
  #lab .dg-state{color:var(--tone);font-weight:680;letter-spacing:-.025em}
  #lab .dg-chart{display:grid;grid-template-columns:auto repeat(9,minmax(0,1fr));gap:3px;
    padding:16px 0;margin-top:14px;font:600 11px ui-monospace,monospace}
  #lab .dg-axis,#lab .dg-tick{display:grid;grid-template-rows:repeat(3,52px) 26px;
    gap:4px;align-items:center}
  #lab .dg-axis{padding-right:6px}
  #lab .dg-tick{padding:0;background:none;border:0;color:var(--muted);min-width:0;
    font:inherit;border-radius:7px;box-shadow:none;cursor:pointer;justify-items:stretch;
    transition:background .15s;transform:none}
  #lab .dg-tick:is(:hover,:focus-visible,[aria-pressed=true]){outline:2px solid var(--ink);outline-offset:0;color:var(--ink)}
  #lab .dg-tick i{background:var(--soft);height:100%;border-radius:6px}
  #lab .dg-tick i.on{background:var(--tone)}
  #lab .dg-tick[aria-pressed=true] i.on{display:grid;place-items:center}
  #lab .dg-tick[aria-pressed=true] i.on:after{content:'';width:8px;height:8px;background:#0a1723;border-radius:50%}
  #lab .dg-controls label{display:flex;justify-content:space-between;align-items:center;gap:10px}
  #lab .dg-controls input[type=checkbox]{width:19px;height:19px;accent-color:var(--accent);cursor:pointer}
  #lab .dg-controls input[type=range]{width:100%;accent-color:var(--accent);padding:0}
  #lab .dg-controls output{font-variant-numeric:tabular-nums}
  #lab .dg-time{font:600 15px ui-monospace,monospace}
  #lab .dg-reason{font-size:14px;line-height:1.7;min-height:3.4em}
  @media(max-width:480px){#lab .dg-chart{font-size:10px;gap:2px}#lab .dg-axis{padding-right:2px}}
</style>
<div class="workspace">
  <section class="panel">
    <div class="row"><span class="eyebrow">外借決策 · 模擬</span><span class="dg-time" id="dg-clock"></span></div>
    <div aria-live="polite">
      <div class="row"><strong class="metric dg-state" id="dg-action"></strong><b id="dg-note"></b></div>
      <div class="dg-reason muted" id="dg-message"></div>
    </div>
    <div class="dg-chart" id="dg-timeline" role="group" aria-label="選擇取樣時間">
      <div class="dg-axis"><span class="dg-state ALLOW">ALLOW</span><span class="dg-state HOLD">HOLD</span><span class="dg-state DRAIN">DRAIN</span><span class="muted">秒</span></div>
      ${samples.map((_, i) => `<button type="button" class="dg-tick" data-tick="${i}"><i></i><i></i><i></i><span>${i * 5}</span></button>`).join('')}
    </div>
    <div class="muted">這裡固定顯示你選的時間。點選時間欄，修改該次取樣，動畫會從頭重播。</div>
  </section>
  <aside class="panel stack dg-controls">
    <div class="row"><h3>主機狀態</h3><span class="dg-time" id="dg-time"></span></div>
    <label>已插電 <input type="checkbox" id="dg-ac"></label>
    <label>前景影片播放中 <input type="checkbox" id="dg-video"></label>
    <div>
      <label for="dg-gpu">GPU 負載 <output id="dg-load" for="dg-gpu"></output></label>
      <input id="dg-gpu" type="range" min="0" max="100" step="1">
      <div class="muted">上限 35% · 鍵鼠閒置 10 分鐘</div>
    </div>
    <button type="button" id="dg-reset">還原模擬情境</button>
  </aside>
</div>
<p class="tip">比較「先看影片再拔電」和「只拔電」，第 25 秒的決定會不同。DRAIN 代表要求執行中的工作退讓，實際釋放資源仍需執行器配合。</p>
<section class="panel stack" style="margin-top:16px;grid-template-columns:minmax(0,1fr)">
  <div class="row"><h3>用自己的 GPU 容量重跑</h3><a href="https://jonathanttt.github.io/compute-lab-integration/">整合實驗 ↗</a></div>
  <p class="muted">匯入 preflight.mjs 產生的快照。固定套用這次顯存數字，前景活動、電源與其餘訊號仍用模擬值。檔案留在瀏覽器，沒有持續監測。</p>
  <div class="row"><input type="file" id="dg-host" aria-label="GPU 主機 JSON" accept=".json" style="max-width:100%;min-width:0"><button id="dg-clear">移除快照</button></div>
  <p id="dg-report" class="muted" style="overflow-wrap:anywhere" aria-live="polite"></p>
</section>`;

const get = name => lab.querySelector('#dg-' + name);
const ticks = [...lab.querySelectorAll('[data-tick]')];
const walkthrough = mount(initial, (next, focus) => {
  samples = next;
  selected = focus;
  render();
});
function render() {
  let previous;
  const decisions = samples.map((sample, i) => {
    const at = start + i * 5000;
    const availableMiB = report ? report.freeMiB : sample.availableMiB;
    previous = evaluate({...sample, at, availableMiB}, job, at, previous);
    return previous;
  });
  ticks.forEach((tick, i) => {
    const { action } = decisions[i];
    tick.className = 'dg-tick ' + action;
    tick.setAttribute('aria-pressed', String(i === selected));
    tick.setAttribute('aria-label', `第 ${5*i} 秒，${action}，${actions[action]}`);
    tick.querySelectorAll('i').forEach((bar, n) =>
      bar.classList.toggle('on', action === ['ALLOW', 'HOLD', 'DRAIN'][n]));
  });
  const {action, reason} = decisions[selected];
  const sample = samples[selected];
  get('action').className = 'metric dg-state ' + action;
  get('action').textContent = action;
  get('note').textContent = actions[action];
  get('message').textContent = reasons[reason];
  get('time').textContent = '+' + selected * 5 + ' s';
  get('clock').textContent = '台北 20:00:' + String(selected * 5).padStart(2, '0');
  get('ac').checked = sample.ac;
  get('video').checked = sample.interactive;
  get('gpu').value = sample.gpuPct;
  get('load').textContent = sample.gpuPct + '%';
  get('clear').disabled = report === null;
  get('report').textContent = !report ? '示範可用 8 GiB，保留 2 GiB，工作需求 4 GiB。'
    : !report.ok ? '停止外借 · ' + report.issue
    : report.capturedAt + ' · 可用 ' + report.freeMiB + ' MiB，保留 2 GiB 後最多可借 ' +
      report.usableGiB + ' 個完整 GiB。';
  walkthrough({ samples, decisions, selected, report, job });
}
ticks.forEach((tick, i) => tick.onclick = () => { selected = i; render(); });
get('ac').onchange = e => { samples[selected].ac = e.target.checked; render(); };
get('video').onchange = e => { samples[selected].interactive = e.target.checked; render(); };
get('gpu').oninput = e => { samples[selected].gpuPct = e.target.valueAsNumber; render(); };
get('reset').onclick = () => { samples = initial(); selected = 3; render(); };
connectHostInput(get('host'), get('clear'), value => { report = value; render(); });
render();
