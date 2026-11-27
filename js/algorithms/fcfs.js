// fcfs.js - First-Come, First-Served.
// Rule: the process that has waited in the ready queue the longest goes next.
// Not preemptive: once running, a process keeps the CPU until its burst ends.
Algorithms.fcfs = {
  label: 'FCFS',
  usesQuantum: false,
  pick(ready) {
    const p = ready[0];                     // front of the queue = waited longest
    return { proc: p, why: T => `${T.name(p.pid)} was first in line (${ready.length} waiting), so FCFS picks it.` };
  }
};
