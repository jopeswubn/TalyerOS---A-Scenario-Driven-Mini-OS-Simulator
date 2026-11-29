//smaller number, higher priority
SCHEDULING_ALGORITHMS.priority = {
  label: 'Priority',
  usesTimeQuantum: false,
  selectNextProcess(readyQueue) {
    let highestPriorityProcess = readyQueue[0];
    for (const process of readyQueue) {
      if (process.priority < highestPriorityProcess.priority) highestPriorityProcess = process;
    }

    return {
      process: highestPriorityProcess,
      explainChoice: translations => translations.decisions.priority(
        translations.formatProcessName(highestPriorityProcess.pid),
        highestPriorityProcess.priority,
        readyQueue.length
      )
    };
  }
};
