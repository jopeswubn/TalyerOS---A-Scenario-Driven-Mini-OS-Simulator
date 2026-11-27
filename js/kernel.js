// kernel.js - the simulation engine ("the kernel").
// One call to tick() = one time unit. It never touches the screen, it only changes data.
// The simulation is deterministic, so the Time Machine can rewind by resetting and replaying (goTo).

class Simulator {
  constructor(specs, algo, quantum) {
    this.specs = specs; this.algo = algo; this.quantum = quantum;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.procs = this.specs.map(createPCB);
    this.pending = [...this.procs].sort((a, b) => a.arrival - b.arrival || a.pid - b.pid); // not arrived yet
    this.ready = [];          // READY queue
    this.waiting = [];        // WAITING (doing I/O)
    this.running = null;      // the process on the CPU
    this.gantt = [];          // pid that ran at each time unit (-1 = idle)
    this.log = [];            // kernel log (system calls)
    this.decisions = [];      // every scheduling decision, for the "Why?" box
    this.completed = [];      // finished processes, in the order they finished
    this.ctxSwitches = 0; this.lastPid = -1; this.qLeft = 0; this.mode = 'IDLE';
    this.done = this.procs.length === 0;
  }

  // Record a system call in the kernel log (the kernel is busy -> KERNEL MODE this tick)
  sys(type, p, x) { this.log.push({ t: this.time, type, pid: p.pid, x }); this.kernelBusy = true; }

  makeReady(p) { p.state = 'READY'; this.ready.push(p); }

  tick() {
    if (this.done) return;
    const t = this.time;
    this.kernelBusy = false;

    // 1) NEW → READY: processes whose arrival time has come
    while (this.pending.length && this.pending[0].arrival <= t) {
      const p = this.pending.shift();
      this.makeReady(p);
      this.sys('create_process', p);
      this.sys('create_thread', p, p.threads.length);
    }

    // 2) READY → RUNNING: if the CPU is free, ask the scheduling algorithm who goes next
    if (!this.running && this.ready.length) {
      const d = this.algo.pick(this.ready, { time: t, quantum: this.quantum });
      const p = d.proc;
      this.ready.splice(this.ready.indexOf(p), 1);
      p.state = 'RUNNING';
      if (p.firstRun < 0) p.firstRun = t;                                   // for response time
      if (this.lastPid !== -1 && this.lastPid !== p.pid) this.ctxSwitches++; // context switch
      this.lastPid = p.pid;
      this.qLeft = this.quantum;
      this.running = p;
      this.decisions.push({ t, pid: p.pid, why: d.why });
      this.sys('dispatch', p);
      this.log[this.log.length - 1].d = this.decisions.length - 1;   // link this log line to its decision (for "Why?")
    }

    // 3) WAITING → READY: tick down I/O for processes that were already waiting
    const still = [];
    for (const p of this.waiting) {
      if (--p.ioLeft <= 0) {
        p.burstIdx++; p.burstLeft = p.bursts[p.burstIdx].len;   // next burst is always CPU
        this.makeReady(p); this.sys('io_done', p);
      } else still.push(p);
    }
    this.waiting = still;

    // 4) Run the CPU for one time unit
    const r = this.running;
    if (r) {
      this.gantt.push(r.pid);
      r.burstLeft--; r.remaining--; this.qLeft--;
      if (r.burstLeft <= 0) {
        this.running = null;
        r.burstIdx++;
        if (r.burstIdx >= r.bursts.length) {                    // RUNNING → TERMINATED
          r.state = 'TERMINATED'; r.finish = t + 1; this.sys('terminate', r); this.completed.push(r);
        } else {                                                // RUNNING → WAITING (I/O request)
          r.state = 'WAITING'; r.ioLeft = r.bursts[r.burstIdx].len;
          this.waiting.push(r); this.sys('io_request', r);
        }
      } else if (this.algo.usesQuantum && this.qLeft <= 0) {
        if (this.ready.length) {                                // quantum over: RUNNING → READY
          this.running = null; this.makeReady(r); this.sys('yield', r);
        } else this.qLeft = this.quantum;                       // nobody else waiting: keep going
      }
    } else this.gantt.push(-1);                                 // idle CPU

    this.mode = this.kernelBusy ? 'KERNEL' : (r ? 'USER' : 'IDLE');
    this.time++;
    if (!this.pending.length && !this.ready.length && !this.waiting.length && !this.running) this.done = true;
  }

  // Time Machine: replay from the start until time t
  goTo(t) { this.reset(); while (this.time < t && !this.done) this.tick(); }

  // Averages over finished processes
  stats() {
    const f = this.procs.filter(p => p.state === 'TERMINATED'), n = f.length || 1;
    const avg = fn => f.reduce((a, p) => a + fn(p), 0) / n;
    const busy = this.gantt.filter(x => x >= 0).length;
    return {
      finished: f.length, total: this.procs.length,
      wait: avg(p => p.finish - p.arrival - p.totalCpu - p.totalIo),
      turnaround: avg(p => p.finish - p.arrival),
      response: avg(p => p.firstRun - p.arrival),
      ctx: this.ctxSwitches, util: this.time ? busy / this.time * 100 : 0
    };
  }
}
