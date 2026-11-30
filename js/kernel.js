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
    this.resourceWaitQueue = [];
    this.sharedResources = { 'Lock A': null, 'Lock B': null };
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
    this.isDeadlockDemo = false;
    this.deadlockCycle = null;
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

  executeNextThreadInstruction(process) {
    const thread = process.threads[process.nextThreadIndex];
    process.nextThreadIndex = (process.nextThreadIndex + 1) % process.threads.length;
    const registers = thread.registers;
    const instructionIndex = registers.programCounter % process.addressSpace.program.instructions.length;
    const instruction = process.addressSpace.program.instructions[instructionIndex];

    if (instruction === 'ADD AX, BX') {
      const sum = registers.general.AX + registers.general.BX;
      registers.general.AX = sum & 0xFFFF;
      registers.flags.zero = Number(registers.general.AX === 0);
      registers.flags.carry = Number(sum > 0xFFFF);
      process.addressSpace.heap.sharedInstructionCount++;
    } else if (instruction === 'PUSH AX') {
      thread.privateStack.push(registers.general.AX);
      registers.stackPointer -= 4;
    } else if (instruction === 'POP R0' && thread.privateStack.length) {
      registers.general.R0 = thread.privateStack.pop();
      registers.stackPointer += 4;
      registers.flags.zero = Number(registers.general.R0 === 0);
    }

    registers.programCounter++;
  }

  acquireSharedResource(process, resourceName) {
    if (!(resourceName in this.sharedResources)) {
      throw new Error(`Unknown shared resource: ${resourceName}`);
    }
    if (this.sharedResources[resourceName] === null) {
      this.sharedResources[resourceName] = process.pid;
      process.heldResources.push(resourceName);
      this.recordKernelEvent('resource_acquired', process, resourceName);
      return true;
    }

    process.state = 'RESOURCE_WAITING';
    process.waitingForResource = resourceName;
    this.resourceWaitQueue.push(process);
    this.recordKernelEvent('resource_wait', process, resourceName);
    this.detectDeadlock();
    return false;
  }

  detectDeadlock() {
    for (const startingProcess of this.processes) {
      const chain = [];
      let process = startingProcess;
      while (process && process.waitingForResource) {
        const repeatedIndex = chain.findIndex(item => item.pid === process.pid);
        if (repeatedIndex >= 0) {
          const cycle = chain.slice(repeatedIndex).map(item => item.pid);
          cycle.push(process.pid);
          this.deadlockCycle = cycle;
          this.recordKernelEvent('deadlock_detected', process, cycle.join(' → '));
          return cycle;
        }
        chain.push(process);
        const ownerProcessId = this.sharedResources[process.waitingForResource];
        process = this.processes.find(item => item.pid === ownerProcessId);
      }
    }
    return null;
  }

  releaseSharedResource(resourceName) {
    if (!(resourceName in this.sharedResources)) {
      throw new Error(`Unknown shared resource: ${resourceName}`);
    }
    const ownerProcessId = this.sharedResources[resourceName];
    if (ownerProcessId === null || ownerProcessId === undefined) return false;
    const owner = this.processes.find(process => process.pid === ownerProcessId);
    if (owner) owner.heldResources = owner.heldResources.filter(resource => resource !== resourceName);
    this.sharedResources[resourceName] = null;

    const waitingIndex = this.resourceWaitQueue.findIndex(
      process => process.waitingForResource === resourceName
    );
    if (owner) this.recordKernelEvent('resource_released', owner, resourceName);
    if (waitingIndex >= 0) {
      const waitingProcess = this.resourceWaitQueue.splice(waitingIndex, 1)[0];
      this.sharedResources[resourceName] = waitingProcess.pid;
      waitingProcess.heldResources.push(resourceName);
      waitingProcess.waitingForResource = null;
      this.enqueueReadyProcess(waitingProcess);
      this.recordKernelEvent('resource_acquired', waitingProcess, resourceName);
    }
    this.deadlockCycle = null;
    this.detectDeadlock();
    return true;
  }

  releaseProcessResources(process) {
    for (const resourceName of [...process.heldResources]) {
      this.releaseSharedResource(resourceName);
    }
  }

  triggerDeadlockDemo() {
    if (this.processes.length !== 2) {
      throw new Error('The deadlock demonstration requires exactly two processes.');
    }
    this.isDeadlockDemo = true;
    this.pendingProcesses = [];
    this.readyQueue = [];
    this.blockedProcesses = [];
    this.resourceWaitQueue = [];
    this.sharedResources = { 'Lock A': this.processes[0].pid, 'Lock B': this.processes[1].pid };

    const firstProcess = this.processes[0];
    const secondProcess = this.processes[1];
    firstProcess.state = 'RUNNING';
    firstProcess.heldResources = ['Lock A'];
    secondProcess.state = 'RUNNING';
    secondProcess.heldResources = ['Lock B'];
    this.recordKernelEvent('resource_acquired', firstProcess, 'Lock A');
    this.recordKernelEvent('resource_acquired', secondProcess, 'Lock B');
    this.acquireSharedResource(firstProcess, 'Lock B');
    this.acquireSharedResource(secondProcess, 'Lock A');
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
      this.executeNextThreadInstruction(runningProcess);
      runningProcess.remainingCpuBurst--;
      runningProcess.remainingCpuTime--;
      this.remainingQuantum--;

      if (runningProcess.remainingCpuBurst <= 0) {
        this.runningProcess = null;
        runningProcess.currentBurstIndex++;
        if (runningProcess.currentBurstIndex >= runningProcess.burstSequence.length) {
          this.releaseProcessResources(runningProcess);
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
        !this.blockedProcesses.length && !this.resourceWaitQueue.length && !this.runningProcess) {
      this.isComplete = true;
    }
  }

  rewindToTime(targetTime) {
    const replayDeadlockDemo = this.isDeadlockDemo;
    this.reset();
    if (replayDeadlockDemo) this.triggerDeadlockDemo();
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
