// sjf.js - Shortest Job First (non-preemptive).
// Rule: look at every ready process and choose the one with the SHORTEST next CPU burst.
// Good for low average waiting time, but long jobs can starve.
Algorithms.sjf = {
  label: 'SJF',
  usesQuantum: false,
  pick(ready) {
    let best = ready[0];
    for (const p of ready) if (p.burstLeft < best.burstLeft) best = p;   // ties: earlier in queue wins
    return { proc: best, why: T => `${T.name(best.pid)} has the shortest ${T.burst} (${best.burstLeft}) out of ${ready.length} waiting.` };
  }
};
