class SchedulingSimulator {
  constructor(processSpecifications, schedulingAlgorithm, timeQuantum) {
    this.processSpecifications = processSpecifications;
    this.schedulingAlgorithm = schedulingAlgorithm;
    this.timeQuantum = timeQuantum;
    this.reset();
  }

  reset() {
    this.currentTime = 0;
    this.processes = this.processSpecifications.map(createProcessControlBlock);
    this.pendingProcesses = [...this.processes].sort((first, second) =>
      first.arrivalTime - second.arrivalTime || first.pid - second.pid);
    this.readyQueue = [];
    this.blockedProcesses = [];
    this.runningProcess = null;
    this.ganttTimeline = [];
    this.kernelLog = [];
    this.schedulingDecisions = [];
    this.completedProcesses = [];
    this.contextSwitchCount = 0;
    this.lastProcessId = -1;
    this.remainingQuantum = 0;
    this.cpuMode = 'IDLE';
    this.kernelBusyThisTick = false;
    this.isComplete = this.processes.length === 0;
  }

  recordKernelEvent(type, process, details) {
    this.kernelLog.push({
      time: this.currentTime,
      type,
      processId: process.pid,
      details
    });
    this.kernelBusyThisTick = true;
  }

  enqueueReadyProcess(process) {
    process.state = 'READY';
    this.readyQueue.push(process);
  }

  advanceOneTimeUnit() {
    if (this.isComplete) return;

    const currentTime = this.currentTime;
    this.kernelBusyThisTick = false;

    // new to ready.
    while (this.pendingProcesses.length && this.pendingProcesses[0].arrivalTime <= currentTime) {
      const process = this.pendingProcesses.shift();
      this.enqueueReadyProcess(process);
      this.recordKernelEvent('create_process', process);
      this.recordKernelEvent('create_thread', process, process.threads.length);
    }

    // ready to running
    if (!this.runningProcess && this.readyQueue.length) {
      const decision = this.schedulingAlgorithm.selectNextProcess(
        this.readyQueue,
        { time: currentTime, quantum: this.timeQuantum }
      );
      const selectedProcess = decision.process;
      this.readyQueue.splice(this.readyQueue.indexOf(selectedProcess), 1);
      selectedProcess.state = 'RUNNING';
      if (selectedProcess.firstRunTime < 0) selectedProcess.firstRunTime = currentTime;
      if (this.lastProcessId !== -1 && this.lastProcessId !== selectedProcess.pid) {
        this.contextSwitchCount++;
      }
      this.lastProcessId = selectedProcess.pid;
      this.remainingQuantum = this.timeQuantum;
      this.runningProcess = selectedProcess;
      this.schedulingDecisions.push({
        time: currentTime,
        processId: selectedProcess.pid,
        explainChoice: decision.explainChoice
      });
      this.recordKernelEvent('dispatch', selectedProcess);
      this.kernelLog[this.kernelLog.length - 1].decisionIndex = this.schedulingDecisions.length - 1;
    }

    // waiting to ready
    const stillBlockedProcesses = [];
    for (const process of this.blockedProcesses) {
      if (--process.remainingIoTime <= 0) {
        process.currentBurstIndex++;
        process.remainingCpuBurst = process.burstSequence[process.currentBurstIndex].duration;
        this.enqueueReadyProcess(process);
        this.recordKernelEvent('io_done', process);
      } else {
        stillBlockedProcesses.push(process);
      }
    }
    this.blockedProcesses = stillBlockedProcesses;

    //run cpu
    const runningProcess = this.runningProcess;
    if (runningProcess) {
      this.ganttTimeline.push(runningProcess.pid);
      runningProcess.remainingCpuBurst--;
      runningProcess.remainingCpuTime--;
      this.remainingQuantum--;

      if (runningProcess.remainingCpuBurst <= 0) {
        this.runningProcess = null;
        runningProcess.currentBurstIndex++;
        if (runningProcess.currentBurstIndex >= runningProcess.burstSequence.length) {
          runningProcess.state = 'TERMINATED';
          runningProcess.finishTime = currentTime + 1;
          this.recordKernelEvent('terminate', runningProcess);
          this.completedProcesses.push(runningProcess);
        } else {
          runningProcess.state = 'WAITING';
          runningProcess.remainingIoTime = runningProcess.burstSequence[runningProcess.currentBurstIndex].duration;
          this.blockedProcesses.push(runningProcess);
          this.recordKernelEvent('io_request', runningProcess);
        }
      } else if (this.schedulingAlgorithm.usesTimeQuantum && this.remainingQuantum <= 0) {
        if (this.readyQueue.length) {
          this.runningProcess = null;
          this.enqueueReadyProcess(runningProcess);
          this.recordKernelEvent('yield', runningProcess);
        } else {
          this.remainingQuantum = this.timeQuantum;
        }
      }
    } else {
      this.ganttTimeline.push(-1);
    }

    this.cpuMode = this.kernelBusyThisTick ? 'KERNEL' : (runningProcess ? 'USER' : 'IDLE');
    this.currentTime++;
    if (!this.pendingProcesses.length && !this.readyQueue.length &&
        !this.blockedProcesses.length && !this.runningProcess) {
      this.isComplete = true;
    }
  }

  rewindToTime(targetTime) {
    this.reset();
    while (this.currentTime < targetTime && !this.isComplete) {
      this.advanceOneTimeUnit();
    }
  }

  getStatistics() {
    const finishedProcesses = this.processes.filter(process => process.state === 'TERMINATED');
    const finishedProcessCount = finishedProcesses.length;
    const average = getValue => finishedProcesses.reduce(
      (total, process) => total + getValue(process), 0
    ) / (finishedProcessCount || 1);
    const busyTime = this.ganttTimeline.filter(processId => processId >= 0).length;

    return {
      finishedProcessCount,
      totalProcessCount: this.processes.length,
      averageWaitingTime: average(process =>
        process.finishTime - process.arrivalTime - process.totalCpuTime - process.totalIoTime),
      averageTurnaroundTime: average(process => process.finishTime - process.arrivalTime),
      averageResponseTime: average(process => process.firstRunTime - process.arrivalTime),
      contextSwitchCount: this.contextSwitchCount,
      cpuUtilization: this.currentTime ? busyTime / this.currentTime * 100 : 0
    };
  }
}
