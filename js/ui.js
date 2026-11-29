// ui.js - connects the simulation (kernel.js) to the screen.
// Sections: setup, generator, controls, drawing, compare.

const $ = id => document.getElementById(id);
let specs = [];          // editable process recipes
let sim = null;          // the running Simulator
let timer = null, fin = null;
let view = 'os', T = Views.os;
let maxT = 0;            // furthest time reached (for the Time Machine slider)
let selPid = null, whyEntry = null;   // whyEntry = the log line the user clicked
let logSource = null, logCount = 0, logView = null, selectedLogRow = null;
let hist = [];           // Gantt history up to the furthest time reached (so rewinding keeps the future visible)
const CW = 26;           // width of ONE time unit in the Gantt chart (pixels)
const color = pid => pid < 0 ? '#2b3140' : `hsl(${(pid * 47) % 360} 65% 45%)`;
const SC = { NEW: '#6b7280', READY: '#b8901a', RUNNING: '#2e9e5b', WAITING: '#3a7bd5', TERMINATED: '#f0473a' };
const fmt = n => n.toFixed(1);

// ---------- setup: fill the algorithm dropdown ----------
for (const k in Algorithms) $('algorithm').add(new Option(Algorithms[k].label, k));

// ---------- 5-state diagram (drawn once, then only recoloured) ----------
const NODES = {
  NEW: [5, 42, 110, 36], READY: [165, 42, 110, 36], RUNNING: [365, 42, 110, 36],
  TERMINATED: [525, 42, 110, 36], WAITING: [265, 100, 110, 36]
};
// arrow key = the system call that makes a process travel along it: [path, label x, label y, anchor]
const ARROWS = {
  create_process: ['M115,60H165', 140, 52, 'middle'], dispatch: ['M275,60H365', 320, 52, 'middle'],
  yield: ['M420,42C420,4 220,4 220,42', 320, 30, 'middle'], terminate: ['M475,60H525', 500, 52, 'middle'],
  io_request: ['M420,78Q420,118 375,118', 432, 104, 'start'], io_done: ['M265,118Q220,118 220,78', 212, 104, 'end']
};
function buildLifecycle() {
  const mk = (id, fill) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" style="fill:${fill}"/></marker>`;
  $('lifeCycle').innerHTML = `<defs>${mk('ah', '#4b5366')}${mk('ahl', 'var(--accent)')}</defs>` +
    Object.entries(ARROWS).map(([k, [d, x, y, an]]) =>
      `<path id="ar-${k}" class="arr" d="${d}"/><text id="al-${k}" class="lbl" x="${x}" y="${y}" text-anchor="${an}"></text>`).join('') +
    STATES.map(s => {
      const [x, y, w, h] = NODES[s];
      return `<rect id="nd-${s}" class="node" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"/>
        <text id="nn-${s}" class="nm" x="${x + w / 2}" y="${y + 14}"></text><text id="nc-${s}" class="ct" x="${x + w / 2}" y="${y + h - 6}"></text>`;
    }).join('');
}
buildLifecycle();

// ---------- generator ----------
// The workload decides WHAT SHARE of processes have I/O bursts (and how many each gets):
//   CPU heavy → few (10%) · Balanced → half · I/O heavy → most (90%) · CPU only → none
function generate() {
  const n = Math.max(1, +$('amountOfProcesses').value || 1), kind = $('workLoadSet').value, arrivalRange = Math.max(0, +$('arrivalRange').value || 0);
  const share = { cpu: 0.1, balanced: 0.5, io: 0.9, cpuonly: 0 }[kind];
  const range = { cpu: [1, 2], balanced: [1, 3], io: [2, 5], cpuonly: [0, 0] }[kind];
  const order = [...Array(n).keys()].sort(() => Math.random() - 0.5);       // shuffle: random processes get I/O
  const withIo = new Set(order.slice(0, Math.round(n * share)));
  specs = [];
  for (let i = 0; i < n; i++) specs.push(makeSpec(i + 1, withIo.has(i) ? rnd(...range) : 0, arrivalRange));
  renderSpecs(); rebuild();
}

function renderSpecs() {
  const f = (i, k, min) => `<td><input type="number" min="${min}" value="${specs[i][k]}" data-i="${i}" data-f="${k}"></td>`;
  $('processCustomization').innerHTML = '<table><tr><th style="width:26px">PID</th><th>Arrival</th><th>Burst</th><th>Priority</th><th>I/O #</th><th>I/O len.</th></tr>' +
    specs.map((s, i) => `<tr><td>${s.pid}</td>${f(i, 'arrival', 0)}${f(i, 'cpu', 1)}${f(i, 'priority', 1)}${f(i, 'io', 0)}${f(i, 'ioLen', 1)}</tr>`).join('') + '</table>';
}

// When the user edits a value, update the recipe and restart the simulation
$('processCustomization').addEventListener('change', e => {
  const i = e.target.dataset.i, f = e.target.dataset.f;
  if (i === undefined) return;
  const min = { arrival: 0, io: 0 }[f] ?? 1, s = specs[i];
  s[f] = Math.max(min, Math.floor(+e.target.value) || min);
  if (s.io > s.cpu - 1) { s.io = s.cpu - 1; renderSpecs(); }      // I/O bursts need CPU time between them
  rebuild();
});

// ---------- controls ----------
function rebuild() {
  pause();
  sim = new Simulator(specs, Algorithms[$('algorithm').value], Math.max(1, +$('quantum').value || 1));
  maxT = 0; hist = []; selPid = null; whyEntry = null;
  $('quantumWrap').style.display = sim.algo.usesQuantum ? '' : 'none';
  render();
}
// The play button always shows what a click will do: ▶ Play when stopped, ⏸ Pause when running
function pause() { clearInterval(timer); clearTimeout(fin); timer = fin = null; $('playBtn').textContent = '▶ Play'; }
function step() {
  if (sim.done) return pause();
  sim.tick(); render(true);
  if (sim.done) pause();
}
function start() {
  if (timer || sim.done) return;
  timer = setInterval(step, Math.max(20, 1000 / +$('speed').value));
  $('playBtn').textContent = '⏸ Pause';
}
// Finish runs in small chunks so the page never freezes, even with thousands of processes
function finish() {
  pause(); $('playBtn').textContent = '⏸ Pause';
  (function chunk() {
    for (let i = 0; i < 300 && !sim.done; i++) sim.tick();
    render(true);
    if (!sim.done) fin = setTimeout(chunk, 0); else pause();
  })();
}

$('generateBtn').onclick = generate;
$('algorithm').onchange = $('quantum').onchange = rebuild;
$('resetBtn').onclick = rebuild;
$('playBtn').onclick = () => {                                  // one button: Play ⇄ Pause
  if (timer || fin) return pause();
  if (sim.done) { sim.goTo(0); render(true); }                  // finished? play again from the start
  start();
};
$('startBtn').onclick = () => { pause(); sim.goTo(0); render(true); };                        // very start
$('prevBtn').onclick = () => { pause(); sim.goTo(Math.max(0, sim.time - 1)); render(true); };  // one step back
$('nextBtn').onclick = () => { pause(); step(); };                                              // one step forward
$('finishBtn').onclick = finish;
$('speed').oninput = () => { if (timer) { pause(); start(); } };
$('generatorHideShowBtn').onclick = () => {                                  // ◀ hides the generator, ▶ shows it again
  const c = $('generator').classList.toggle('collapsed');
  $('generatorHideShowBtn').textContent = c ? '▶' : '◀'; $('generatorHideShowBtn').title = c ? 'Show generator' : 'Hide generator'; render();
};
$('viewBtn').onclick = () => {
  view = view === 'os' ? 'story' : 'os';
  document.body.classList.toggle('story', view === 'story');
  $('viewBtn').textContent = view === 'os' ? 'Story View' : 'OS View'; render();
};
$('log').onclick = e => {                                       // click a log line: see the reason behind it
  const row = e.target.closest('.ll[data-i]'); if (!row) return;
  const entry = sim.log[+row.dataset.i];
  whyEntry = whyEntry === entry ? null : entry;
  if (selectedLogRow) selectedLogRow.classList.remove('sel');
  selectedLogRow = whyEntry ? row : null;
  if (selectedLogRow) selectedLogRow.classList.add('sel');
  render();                                                     // click again to go back to "latest decision"
};
$('processTable').onclick = e => { const tr = e.target.closest('tr[data-pid]'); if (tr) { selPid = +tr.dataset.pid; render(); } };
// Time Machine: click or drag on the Gantt chart to jump to that time
let scrubbing = false;
function jump(e) {
  const t = Math.min(maxT, Math.max(0, Math.floor((e.offsetX + $('ganttChartWrap').scrollLeft) / CW)));
  if (t !== sim.time) { pause(); sim.goTo(t); render(); }
}
$('ganttBlock').onpointerdown = e => { scrubbing = true; e.target.setPointerCapture(e.pointerId); jump(e); };
$('ganttBlock').onpointermove = e => { if (scrubbing) jump(e); };
$('ganttBlock').onpointerup = $('ganttBlock').onpointercancel = () => scrubbing = false;
$('ganttChartWrap').onscroll = () => sim && drawTimeline();

// ---------- drawing ----------
// Gantt chart: consecutive time units of the same process are merged into ONE block with ONE label.
function drawGantt(cv, g, a, b, cw) {
  const w = cv.width = cv.clientWidth, h = cv.height = cv.clientHeight, c = cv.getContext('2d'), bh = h - 14;
  cw = cw || w / Math.max(1, b - a);
  c.font = '11px sans-serif'; c.textAlign = 'center';
  for (let i = a, j; i < b && i < g.length; i = j + 1) {
    for (j = i; j + 1 < b && j + 1 < g.length && g[j + 1] === g[i]; j++);     // j = last tick of this run
    const x = (i - a) * cw, bw = (j - i + 1) * cw;
    c.fillStyle = color(g[i]); c.fillRect(x, 0, Math.max(1, bw - 1), bh);
    if (g[i] >= 0 && bw >= 16) { c.fillStyle = '#fff'; c.fillText(g[i], x + bw / 2, bh / 2 + 4); }
  }
  c.fillStyle = '#999'; c.textAlign = 'left';                                  // time axis
  const every = Math.ceil(30 / cw);
  for (let i = a; i < b; i++) if (i % every === 0) c.fillText(i, (i - a) * cw + 1, h - 2);
  return cw;
}

// Live Gantt chart: ONE column per time unit (axis interval = 1), consecutive time units of the
// same process merged into one block with one label. Only the visible part is drawn, so the
// chart can be thousands of time units long. Dimmed part = the future (after the current time).
function drawTimeline() {
  const wrap = $('ganttChartWrap'), cv = $('ganttBlock'), g = hist, cur = sim.time;
  const w = cv.width = wrap.clientWidth, h = cv.height = cv.clientHeight, c = cv.getContext('2d');
  cv.style.width = w + 'px';
  const sl = wrap.scrollLeft, bh = h - 16, last = Math.min(g.length, Math.ceil((sl + w) / CW) + 1);
  let i = Math.floor(sl / CW);
  while (i > 0 && g[i - 1] === g[i]) i--;                       // start at the beginning of a block
  c.font = '11px sans-serif'; c.textAlign = 'center';
  while (i < last) {
    let j = i; while (j + 1 < g.length && g[j + 1] === g[i]) j++;
    const x = i * CW - sl, bw = (j - i + 1) * CW;
    c.fillStyle = color(g[i]); c.fillRect(x, 0, Math.max(1, bw - 1), bh);
    const a = Math.max(x, 0), b = Math.min(x + bw, w);          // one label, centred on the visible part
    if (b - a >= 16) { c.fillStyle = g[i] >= 0 ? '#fff' : '#8b93a7'; c.fillText(g[i] >= 0 ? g[i] : 'idle', (a + b) / 2, bh / 2 + 4); }
    i = j + 1;
  }
  if (cur < g.length) { c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(Math.max(0, cur * CW - sl), 0, w, bh); }   // future
  c.fillStyle = '#fff'; c.fillRect(cur * CW - sl - 1, 0, 2, bh + 4);                                         // "now" marker
  c.font = '10px sans-serif'; c.textAlign = 'left';
  for (let k = Math.floor(sl / CW); k <= Math.ceil((sl + w) / CW); k++) {                                    // time axis, every 1
    c.fillStyle = k === cur ? '#fff' : '#8b93a7'; c.fillRect(k * CW - sl, bh, 1, 3); c.fillText(k, k * CW - sl + 2, h - 3);
  }
}

function render(follow) {
  T = Views[view]; const s = sim, r = s.running, st = s.stats();
  if (s.time >= maxT) { maxT = s.time; hist = s.gantt; }          // remember the furthest point for the Time Machine
  document.querySelectorAll('[data-t]').forEach(el => el.textContent = T[el.dataset.t]);

  // Active CPU + mode indicator
  $('cpuBlock').innerHTML = r
    ? `<div class="big" style="background:${color(r.pid)}">${T.name(r.pid)}</div><div>${T.burst} left: <b>${r.burstLeft}</b>${s.algo.usesQuantum ? `<br>${T.shift} left: <b>${s.qLeft}</b>` : ''}</div>`
    : `<div class="big">IDLE</div><div>no process running</div>`;
  $('mode').textContent = T[s.mode]; $('mode').className = 'mode ' + s.mode;

  // 5-state model: a state lights up while it holds processes; an arrow lights up when a process just travelled on it
  const count = {}; STATES.forEach(x => count[x] = 0);
  s.procs.forEach(p => count[p.state]++);
  STATES.forEach(x => {
    const n = $('nd-' + x); n.style.fill = count[x] ? SC[x] : ''; n.style.stroke = count[x] ? '#fff' : '';
    $('nn-' + x).textContent = T[x]; $('nc-' + x).textContent = count[x];
  });
  const lit = new Set();
  for (let i = s.log.length - 1; i >= 0 && s.log[i].t >= s.time - 1; i--) lit.add(s.log[i].type);
  for (const k in ARROWS) { $('ar-' + k).classList.toggle('on', lit.has(k)); $('al-' + k).textContent = T.arrows[k]; }

  // Three queues: ready, blocked (waiting for I/O) and completed. Each shows as many chips as fit in two rows.
  const cap = Math.max(3, Math.floor($('readyQueue').clientWidth / (view === 'os' ? 52 : 84)) * 2 - 1);
  const chips = (list, extra) => list.map(p => `<span class="chip" style="background:${color(p.pid)}">${T.name(p.pid)}${extra ? ' ' + extra(p) : ''}</span>`).join('');
  const fill = (id, count, html) => { $(id + 'Queue').innerHTML = html || '<small>empty</small>'; $(id + 'ProcessesNumber').textContent = `(${count})`; };
  const more = (n, word) => n > cap ? `<span class="more">${word}</span>` : '';
  fill('ready', s.ready.length, chips(s.ready.slice(0, cap)) + more(s.ready.length, `+${s.ready.length - cap} more`));
  fill('blocked', s.waiting.length, chips(s.waiting.slice(0, cap), p => `(${p.ioLeft})`) + more(s.waiting.length, `+${s.waiting.length - cap} more`));
  fill('done', s.completed.length, more(s.completed.length, `${s.completed.length - cap} earlier…`) + chips(s.completed.slice(-cap)));

  // Gantt chart / Time Machine: make the scroll area long enough, keep "now" in view while playing
  const wrap = $('ganttChartWrap'); $('ganttChartInner').style.width = Math.max(wrap.clientWidth, (maxT + 3) * CW) + 'px';
  if (follow) { const mx = s.time * CW; if (mx < wrap.scrollLeft || mx > wrap.scrollLeft + wrap.clientWidth - CW) wrap.scrollLeft = Math.max(0, mx - wrap.clientWidth / 2); }
  drawTimeline(); $('timeLabel').textContent = `Time = ${s.time} / ${maxT}`;

  // Metrics
  $('metrics').innerHTML = `<span>time = <b>${s.time}</b></span><span>Done <b>${st.finished}/${st.total}</b></span>
    <span>Avg waiting <b>${fmt(st.wait)}</b></span><span>Avg turnaround <b>${fmt(st.turnaround)}</b></span>
    <span>Avg response <b>${fmt(st.response)}</b></span><span>${T.ctx} <b>${st.ctx}</b></span><span>CPU use <b>${fmt(st.util)}%</b></span>`;

  // Process table (keeps its scroll position while updating). Times appear once they are known.
  const box = $('processTable'), y = box.scrollTop, MAX = 400, dash = '–';
  box.innerHTML = '<table class="pt"><thead><tr><th>PID</th><th>State</th><th>Arr</th><th>Burst</th><th>Left</th><th>Pri</th><th>I/O</th><th>Completion</th><th>Turnaround</th><th>Waiting</th><th>Response</th></tr></thead><tbody>' +
    s.procs.slice(0, MAX).map(p => {
      const done = p.state === 'TERMINATED', tat = p.finish - p.arrival;
      return `<tr data-pid="${p.pid}" class="${p.state} ${p.pid === selPid ? 'sel' : ''}"><td>${T.name(p.pid)}</td> <td><span class="dot" style="background:${SC[p.state]}"></span>${T[p.state]}</td><td>${p.arrival}</td>
        <td>${p.totalCpu}</td><td>${p.remaining}</td><td>${p.priority}</td><td>${p.ioCount}</td>
        <td>${done ? p.finish : dash}</td><td>${done ? tat : dash}</td><td>${done ? tat - p.totalCpu - p.totalIo : dash}</td>
        <td>${p.firstRun >= 0 ? p.firstRun - p.arrival : dash}</td></tr>`;
    }).join('') + '</tbody></table>' +
    (s.procs.length > MAX ? `<small>…showing the first ${MAX} of ${s.procs.length}</small>` : '');
  box.scrollTop = y;

  // Inspector: PCB + TCB of the selected process
  const p = s.procs.find(q => q.pid === selPid);
  $('checkPCB/TCB').innerHTML = p ? `<b>${T.name(p.pid)}</b> · ${T[p.state]} · priority ${p.priority} · arrival ${p.arrival}<br>
    Burst time ${p.totalCpu} (left ${p.remaining}) · ${p.ioCount} I/O burst(s) of ${p.ioCount ? p.totalIo / p.ioCount : 0}<br>
    Parent: ${p.parent ? T.name(p.parent) : 'none'} · PC register: ${p.totalCpu - p.remaining}<br>
    ${p.threads.map(th => `${T.thread} ${th.tid}: ${T[p.state]}, ${th.stack}`).join('<br>')}<br>
    <i>Shared: code, heap, open files</i>` : 'Click a row in the table.';

  // Kernel log (newest first). Append only new events to avoid rebuilding a long history on every tick.
  const text = e => T.sys[e.type].replace('{n}', T.name(e.pid)).replace('{x}', e.x);
  const logBox = $('log');
  const rebuildLog = logSource !== s.log || logCount > s.log.length || logView !== view;
  if (logSource !== s.log && whyEntry && !s.log.includes(whyEntry)) whyEntry = null;
  if (rebuildLog) {
    logBox.replaceChildren();
    logCount = 0;
    selectedLogRow = null;
  }
  const firstNewIndex = rebuildLog ? 0 : logCount;
  const newLines = document.createDocumentFragment();
  for (let i = s.log.length - 1; i >= firstNewIndex; i--) {
    const e = s.log[i];
    const row = document.createElement('div');
    row.className = `ll ${e.type}${e === whyEntry ? ' sel' : ''}`;
    row.dataset.i = i;
    row.textContent = `t${e.t}: ${text(e)}`;
    if (e === whyEntry) selectedLogRow = row;
    newLines.appendChild(row);
  }
  if (rebuildLog) logBox.appendChild(newLines);
  else if (newLines.childNodes.length) logBox.insertBefore(newLines, logBox.firstChild);
  logSource = s.log;
  logCount = s.log.length;
  logView = view;

  // "Why?" box: the reason for the clicked log line, or for the latest scheduling decision
  if (whyEntry) {
    const d = whyEntry.type === 'dispatch' ? s.decisions[whyEntry.d] : null;
    $('explanation').innerHTML = `<b>t${whyEntry.t}: ${text(whyEntry)}</b><br>` + (d ? d.why(T) : T.explanation[whyEntry.type]);
  } else {
    const d = s.decisions[s.decisions.length - 1];
    $('explanation').textContent = d ? `t=${d.t}: ${d.why(T)}` : 'Press Play, or click a line in the log.';
  }
}

// ---------- compare: run all algorithms on the SAME workload, no page reload ----------
$('compareBtn').onclick = async () => {
  pause(); $('main').hidden = true; $('compare').hidden = false;
  const box = $('comparisonGrid'); box.innerHTML = 'Computing…';
  const q = Math.max(1, +$('quantum').value || 1), res = [];
  for (const k in Algorithms) {
    const s = new Simulator(specs, Algorithms[k], q);
    while (!s.done) s.tick();
    res.push({ label: Algorithms[k].label, s, st: s.stats() });
    await new Promise(r => setTimeout(r));          // let the browser breathe between algorithms
  }
  const best = f => Math.min(...res.map(x => x.st[f]));
  const cls = (x, f) => x.st[f] === best(f) ? 'best' : '';
  box.innerHTML = res.map((x, i) => `<div class="card"><h3>${x.label}</h3><canvas id="cc${i}"></canvas>
    <div class="small">Avg waiting <span class="${cls(x, 'wait')}">${fmt(x.st.wait)}</span><br>
    Avg turnaround <span class="${cls(x, 'turnaround')}">${fmt(x.st.turnaround)}</span><br>
    Avg response <span class="${cls(x, 'response')}">${fmt(x.st.response)}</span><br>
    Context switches <span class="${cls(x, 'ctx')}">${x.st.ctx}</span><br>Total time ${x.s.time}</div></div>`).join('');
  res.forEach((x, i) => drawGantt($('cc' + i), x.s.gantt, 0, x.s.gantt.length));
};
$('backBtn').onclick = () => { $('compare').hidden = true; $('main').hidden = false; render(); };
window.onresize = () => sim && render();

// ---------- keyboard shortcuts ----------
const KEYS = { 
  ArrowLeft: 'prevBtn', 
  ArrowRight: 'nextBtn', 
  ' ': 'playBtn', 
  1: 'startBtn', 
  0: 'finishBtn', 
  r: 'resetBtn', 
  x: 'viewBtn', 
  '+': 'speedUp', 
  '=': 'speedUp', 
  '-': 'speedDown'
};

function stepSpeed(delta) {
  const sel = $('speed');
  const next = sel.selectedIndex + delta;
  if (next >= 0 && next < sel.options.length) {
    sel.selectedIndex = next;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  sel.blur();
}

document.addEventListener('keydown', e => {
  const tag = e.target.tagName;
  const action = KEYS[e.key];

  // Ignore typing in text fields; only ignore SELECT if the key isn't a player shortcut
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (tag === 'SELECT' && !action) return;

  if (!action || $('main').hidden || e.ctrlKey || e.altKey || e.metaKey) return;

  e.preventDefault();                       // stop the page/buttons from reacting to the key themselves
  if (e.repeat && e.key === ' ') return;    // holding Space shouldn't flip Play/Pause repeatedly

  if (action === 'speedUp') {
    stepSpeed(1);
  } else if (action === 'speedDown') {
    stepSpeed(-1);
  } else {
    $(action).click();                      // same as clicking the button
  }
});

// Keep your existing onchange handler, just make sure it blurs the select at the end
const prevOnChange = $('speed').onchange;
$('speed').onchange = (e) => {
  if (prevOnChange) prevOnChange(e);
  $('speed').blur();
};

generate();   // start with a random workload
