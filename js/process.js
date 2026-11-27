// process.js - how a process (PCB) and its threads (TCB) are built.
//
// The 5 process states:
//   NEW → READY ⇄ RUNNING → TERMINATED
//                   ↓ ↑
//                 WAITING   (RUNNING → WAITING on I/O request, WAITING → READY when I/O is done)
//
// Vocabulary used in this project:
//   Burst time  = total CPU time a process needs to finish
//   CPU burst   = one segment of CPU work (a process with I/O has several segments)
//   I/O burst   = time the process is blocked, waiting for I/O (it does NOT use the CPU)

const STATES = ['NEW', 'READY', 'RUNNING', 'WAITING', 'TERMINATED'];

// All scheduling algorithms register themselves here (see js/algorithms/*.js)
const Algorithms = {};

function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

//   cpu   = burst time (total CPU time)      io    = how many I/O bursts (0 = never waits for I/O)
//   ioLen = length of each I/O burst
function makeSpec(pid, io, arrivalRange) {
  const cpu = rnd(5, 10);
  return { pid, arrival: rnd(0, arrivalRange), cpu, priority: rnd(1, 5),
           io: Math.min(io, cpu - 1),                 // need at least 1 CPU unit between I/O bursts
           ioLen: rnd(2, 5), threads: rnd(1, 3),
           parent: pid % 4 === 0 ? pid - 1 : null };  // every 4th process is a child of the previous one
}

// Split the burst time into CPU bursts separated by I/O bursts.
// Example: cpu=9, io=2, ioLen=3  →  CPU 3, I/O 3, CPU 3, I/O 3, CPU 3
function buildBursts(s) {
  const segs = Math.min(s.io + 1, s.cpu);            // number of CPU bursts
  const base = Math.floor(s.cpu / segs), extra = s.cpu - base * segs;
  const bursts = [];
  for (let i = 0; i < segs; i++) {
    bursts.push({ type: 'cpu', len: base + (i < extra ? 1 : 0) });
    if (i < segs - 1) bursts.push({ type: 'io', len: s.ioLen });
  }
  return bursts;
}

// PCB = Process Control Block: everything the kernel knows about one process.
function createPCB(s) {
  const bursts = buildBursts(s);
  return {
    pid: s.pid, parent: s.parent, state: 'NEW', priority: s.priority, arrival: s.arrival,
    totalCpu: s.cpu, remaining: s.cpu,                      // remaining CPU time
    ioCount: bursts.filter(b => b.type === 'io').length,
    totalIo: bursts.filter(b => b.type === 'io').reduce((a, b) => a + b.len, 0),
    bursts, burstIdx: 0, burstLeft: bursts[0].len, ioLeft: 0,
    firstRun: -1, finish: -1,
    // TCB = Thread Control Block. Threads SHARE code/heap/files but each has a PRIVATE stack and registers.
    threads: Array.from({ length: s.threads }, (_, i) => ({ tid: s.pid * 10 + i + 1, stack: 'private stack #' + (i + 1) }))
  };
}
