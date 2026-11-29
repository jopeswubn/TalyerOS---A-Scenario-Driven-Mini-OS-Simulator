SCHEDULING_ALGORITHMS.fcfs = {
  label: 'FCFS',
  usesTimeQuantum: false,
  selectNextProcess(readyQueue) {
    const selectedProcess = readyQueue[0];
    return {
      process: selectedProcess,
      explainChoice: translations =>
        translations.decisions.fcfs(translations.formatProcessName(selectedProcess.pid), readyQueue.length)
    };
  }
};
