SCHEDULING_ALGORITHMS.sjf = {
  label: 'SJF',
  usesTimeQuantum: false,
  selectNextProcess(readyQueue) {
    let shortestJob = readyQueue[0];
    for (const process of readyQueue) {
      if (process.remainingCpuBurst < shortestJob.remainingCpuBurst) shortestJob = process;
    }

    return {
      process: shortestJob,
      explainChoice: translations => translations.decisions.sjf(
        translations.formatProcessName(shortestJob.pid),
        translations.burst,
        shortestJob.remainingCpuBurst,
        readyQueue.length
      )
    };
  }
};
