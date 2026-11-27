// rr.js - Round Robin.
// Rule: like FCFS, but each process may only run for one "quantum" (time slice).
// When the quantum runs out, the kernel calls yield() and sends it to the back of the queue.
// The quantum is set in the top bar (adjustable).
Algorithms.rr = {
  label: 'Round Robin',
  usesQuantum: true,       // tells the kernel to enforce the time slice
  pick(ready, ctx) {
    const p = ready[0];
    return { proc: p, why: T => `${T.name(p.pid)} is next in the circle. It gets at most ${ctx.quantum} time units, then goes to the back.` };
  }
};
