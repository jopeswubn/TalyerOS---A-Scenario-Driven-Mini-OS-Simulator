// priority.js - Priority scheduling (non-preemptive).
// Rule: choose the ready process with the best priority. Here a SMALLER number = MORE important (1 is highest).
// Weakness: low-priority processes may wait a very long time (starvation).
Algorithms.priority = {
  label: 'Priority',
  usesQuantum: false,
  pick(ready) {
    let best = ready[0];
    for (const p of ready) if (p.priority < best.priority) best = p;    // ties: earlier in queue wins
    return { proc: best, why: T => `${T.name(best.pid)} has priority ${best.priority}, the most important among ${ready.length} waiting (1 = highest).` };
  }
};
