import { teach } from "./teach.mjs";
import { defaults } from "./guard.mjs";

const css = `
.dgw{width:100%;display:grid;gap:13px;font-size:13px;line-height:1.45}
.dgw .dgw-head,.dgw .dgw-path,.dgw .dgw-track{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dgw .dgw-head strong{font-size:17px;color:var(--dgw-color)}
.dgw .dgw-head b{font-size:16px}
.dgw .dgw-checks{display:grid;gap:5px;grid-template-columns:repeat(3,minmax(0,1fr))}
.dgw .dgw-checks span{border-radius:8px;padding:7px 2px;background:#ffffff0e;text-align:center;color:#d6e9ed;overflow-wrap:anywhere}
.dgw .dgw-checks .dgw-alert{background:#f58b452a;color:#ffce9f}
.dgw .dgw-path{color:var(--dgw-color);font-size:14px}
.dgw .dgw-path div{position:relative;flex:1;margin:0 6px;height:3px;background:currentColor;border-radius:3px}
.dgw .dgw-path i{position:absolute;top:50%;left:0;transform:translate(-50%,-50%);padding:6px;background:currentColor;border-radius:50%;box-shadow:0 0 0 4px #ffffff19}
.dgw .dgw-path em{position:absolute;top:50%;right:-5px;transform:translateY(-50%);font:700 17px/1 system-ui;color:currentColor}
.dgw .dgw-desc{color:#d6e9ed;min-height:1.5em}
.dgw .dgw-track{gap:4px;position:relative}
.dgw .dgw-track span{flex:1;text-align:center;font-size:11px;color:#abc0c8}
.dgw .dgw-track span::before{content:"";display:block;height:8px;background:#ffffff20;margin-bottom:4px;border-radius:3px}
.dgw .dgw-track .dgw-past::before{background:var(--dgw-mark)}
.dgw .dgw-track .dgw-now{color:white;font-weight:750}
.dgw .dgw-track .dgw-now::before{background:var(--dgw-mark);outline:1px solid white;outline-offset:2px}
.dgw .dgw-track span:last-child{white-space:nowrap}
@media(max-width:500px){.dgw .dgw-head strong,.dgw .dgw-head b{font-size:14px}.dgw .dgw-checks span{font-size:12px}}
`;

const status = {
  HOLD: ["先不接單", "#a3ccff"],
  DRAIN: ["請背景工作退讓", "#ffb473"],
  ALLOW: ["允許接單", "#61edc8"],
};

const stories = [
  { id: "events", label: "先看影片再拔電", focus: 3,
    intro: "鍵鼠已閒置 10 分鐘。第 15 秒偵測到你在看影片，第 25 秒又拔掉電源。電腦何時能把 GPU 借給別人？" },
  { id: "battery", label: "只拔電", focus: 5,
    intro: "這次沒人看影片。留意第 25 秒改用電池時，系統要不要通知背景工作退讓。" },
  { id: "busy", label: "GPU 忙碌", focus: 3,
    intro: "第 15 秒本機 GPU 負載升到 80%，超過 " + defaults.maxGpuPct + "% 的外借上限。下一次負載降回來時，能立刻再接單嗎？" },
  { id: "quiet", label: "持續閒置", focus: 2,
    intro: "全程插電、沒人看影片，GPU 負載也很低。觀察最早哪一秒能借出 GPU。" },
];

function scene(initial, id) {
  const samples = initial();
  if (id !== "events") samples[3].interactive = false;
  if (id === "quiet" || id === "busy") samples[5].ac = true;
  if (id === "busy") samples[3].gpuPct = 80;
  return samples;
}

function seconds(decision) {
  return (decision.checkedAt - decision.quietSince) / 1000;
}
function reason(decision) {
  switch (decision.reason) {
    case "UNKNOWN": return "GPU 快照無法確認，停止外借";
    case "MEMORY": return "空閒顯存不夠分給工作和本機";
    case "FOREGROUND": return "有人看影片，優先保留本機資源";
    case "POWER": return "正在用電池，暫停外借";
    case "GPU_BUSY": return "本機 GPU 負載超過 " + defaults.maxGpuPct + "%";
    default: return "已連續符合條件 " + seconds(decision) + " 秒，門檻 " + defaults.quietMs / 1000 + " 秒";
  }
}

function explain(decisions, i) {
  const d = decisions[i], before = decisions[i - 1];
  const when = "第 " + i * 5 + " 秒";
  if (d.action === "DRAIN") return when + reason(d) + "。剛才開放過接單，現在要請背景工作退讓。";
  if (d.action === "ALLOW") return before?.action === "ALLOW"
    ? when + "仍符合條件，可繼續接單。"
    : when + "已穩定滿 " + defaults.quietMs / 1000 + " 秒，可以接新工作了。";
  if (d.reason === "QUIET_PERIOD") return when + "條件符合，還要等 " +
    (defaults.quietMs / 1000 - seconds(d)) + " 秒才能接單。";
  return when + reason(d) + "。上一筆沒開放接單，這次只要繼續暫緩。";
}

function narrate(decisions, first, last) {
  const a = decisions[first], b = decisions[last];
  if (first === last) return explain(decisions, last);
  if (first === 0 && b.action === "ALLOW") return "每 5 秒檢查一次。剛開始即使閒置也先等等，連續穩定 10 秒才開放接單。";
  if (first === 4 && a.reason === "QUIET_PERIOD" && b.reason === "POWER" && !seconds(a)) return "第 20 秒重新計時，但才過 5 秒就拔了電源。當時沒開放接單，繼續暫緩就好。";
  if (a.reason === "QUIET_PERIOD" && b.action === "ALLOW" && !seconds(a)) return "第 " + first * 5 +
    " 秒恢復正常，等待時間從零算起。到第 " + last * 5 + " 秒才重新開放接單。";
  if (a.reason !== b.reason && b.action !== "DRAIN") return "第 " + first * 5 + " 秒" +
    reason(a) + "。" + explain(decisions, last);
  return explain(decisions, last);
}

function screen(samples, decisions, i) {
  const sample = samples[i], d = decisions[i];
  const [text, color] = status[d.action];
  const signal = (bad, value) => `<span class="${bad ? "dgw-alert" : ""}">${value}</span>`;
  return `<div class="dgw" data-time="${i}" style="--dgw-color:${color}">
    <div class="dgw-head"><b>第 ${5 * i} 秒</b><strong>${text} · ${d.action}</strong></div>
    <div class="dgw-checks">
      ${signal(!sample.ac, sample.ac ? "已插電" : "用電池")}
      ${signal(sample.interactive, sample.interactive ? "播放影片" : "沒有影片")}
      ${signal(sample.gpuPct > defaults.maxGpuPct, "GPU " + sample.gpuPct + "%")}
    </div>
    <div class="dgw-path" aria-hidden="true"><b>背景工作</b><div><i></i><em>${d.action === "ALLOW" ? "›" : "┃"}</em></div><b>你的 GPU</b></div>
    <div class="dgw-desc">${reason(d)}</div>
    <div class="dgw-track" aria-label="已檢查到第 ${i*5} 秒">${decisions.map((s,k) =>
      `<span class="${k < i ? "dgw-past" : k === i ? "dgw-now" : ""}" style="--dgw-mark:${status[s.action][1]}">${5*k}${k === decisions.length - 1 ? " 秒" : ""}</span>`
    ).join("")}</div>
  </div>`;
}

// Use the exact verdicts already shown on the editable timeline. In between
// samples the moving marker illustrates only the latest admission signal.
export function guardSteps(samples, decisions) {
  const screens = decisions.map((_,i) => screen(samples, decisions, i));
  return [[0,2,"0–10 秒 · 檢查閒置"],[3,3,"15 秒 · 看本機活動"],
    [4,5,"20–25 秒 · 看電源"],[6,8,"30–40 秒 · 再評估"]].map(([first,last,title]) => ({
    title,
    text: narrate(decisions, first, last),
    duration: 3000 + 500 * (last - first),
    html: screens[first],
    tick(root, p) {
      const time = (last-first+1)*p;
      const i = Math.min(last, first+Math.floor(time));
      if (root.querySelector(".dgw").dataset.time !== String(i)) root.innerHTML = screens[i];
      const t = Math.min(1, (time - (i-first)) * 1.35);
      const { action } = decisions[i];
      const left = action === "ALLOW" ? 100*t : action === "DRAIN" ? 100*(1-t) : 18*t;
      root.querySelector(".dgw-path i").style.left = left + "%";
    },
  }));
}

export function mount(initial, apply) {
  const player = teach({
    title: "你的 GPU 現在能借人嗎？",
    css,
  });
  const cases = stories.map(({id, label, focus}) => ({
    id, label, select: () => apply(scene(initial, id), focus),
  }));
  return ({samples, decisions, selected, report, job}) => {
    const active = stories.find(s => scene(initial, s.id).every((frame,i) =>
      ["gpuPct", "interactive", "ac"].every(k => frame[k] === samples[i][k])));
    const intro = active?.intro ?? ("已自訂主機狀態。下方可修改第 " + selected * 5 + " 秒的設定，這裡從頭回放。");
    const memory = !report ? "" : report.ok ?
      " 已套用顯存快照，可用 " + report.freeMiB + " MiB，需 " + (job.mib + defaults.reserveMiB) + " MiB。" :
      " 快照未通過檢查，全程暫緩。";
    player.show({cases, active:active?.id ?? "custom", intro:intro + memory,
      steps:guardSteps(samples,decisions)});
  };
}
