SCHEDULING_ALGORITHMS.rr = {
  label: 'Round Robin',
  usesTimeQuantum: true,       // tells the kernel to enforce the time slice
  selectNextProcess(readyQueue, context) {
    const selectedProcess = readyQueue[0];
    return {
      process: selectedProcess,
      explainChoice: translations =>
        translations.decisions.rr(translations.formatProcessName(selectedProcess.pid), context.quantum)
    };
  }
};
