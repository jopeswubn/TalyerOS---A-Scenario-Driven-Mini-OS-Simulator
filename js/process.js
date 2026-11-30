const PROCESS_STATES = ['NEW', 'READY', 'RUNNING', 'WAITING', 'RESOURCE_WAITING', 'TERMINATED'];

const SCHEDULING_ALGORITHMS = {};

function randomInteger(minimum, maximum) {
  return minimum + Math.floor(Math.random() * (maximum - minimum + 1));
}

function createProcessSpecification(
  processId,
  requestedIoBurstCount,
  minimumArrivalTime,
  maximumArrivalTime,
  minimumCpuBurstTime,
  maximumCpuBurstTime
) {
  const totalCpuTime = randomInteger(minimumCpuBurstTime, maximumCpuBurstTime);
  return {
    pid: processId,
    arrival: randomInteger(minimumArrivalTime, maximumArrivalTime),
    cpu: totalCpuTime,
    priority: randomInteger(1, 5),
    ioBurstCount: Math.min(requestedIoBurstCount, totalCpuTime - 1),
    ioDuration: randomInteger(2, 5),
    threads: randomInteger(1, 3),
    parent: processId % 4 === 0 ? processId - 1 : null
  };
}

function cloneProcessSpecification(parentSpecification, childProcessId) {
  return {
    ...parentSpecification,
    pid: childProcessId,
    parent: parentSpecification.pid
  };
}

// split total cpu time into cpu bursts separated by i/o burst
function buildProcessBursts(specification) {
  const cpuBurstCount = Math.min(specification.ioBurstCount + 1, specification.cpu);
  const baseCpuBurstLength = Math.floor(specification.cpu / cpuBurstCount);
  const extraCpuTime = specification.cpu - baseCpuBurstLength * cpuBurstCount;
  const burstSequence = [];

  for (let burstIndex = 0; burstIndex < cpuBurstCount; burstIndex++) {
    burstSequence.push({
      type: 'cpu',
      duration: baseCpuBurstLength + (burstIndex < extraCpuTime ? 1 : 0)
    });
    if (burstIndex < cpuBurstCount - 1) {
      burstSequence.push({ type: 'io', duration: specification.ioDuration });
    }
  }
  return burstSequence;
}

// pcb 
function createProcessControlBlock(specification) {
  const burstSequence = buildProcessBursts(specification);
  return {
    pid: specification.pid,
    parent: specification.parent,
    state: 'NEW',
    priority: specification.priority,
    arrivalTime: specification.arrival,
    totalCpuTime: specification.cpu,
    remainingCpuTime: specification.cpu,
    ioBurstCount: burstSequence.filter(burst => burst.type === 'io').length,
    totalIoTime: burstSequence
      .filter(burst => burst.type === 'io')
      .reduce((total, burst) => total + burst.duration, 0),
    burstSequence,
    currentBurstIndex: 0,
    remainingCpuBurst: burstSequence[0].duration,
    remainingIoTime: 0,
    firstRunTime: -1,
    finishTime: -1,
    addressSpace: {
      program: { instructions: ['ADD AX, BX', 'PUSH AX', 'ADD AX, BX', 'POP R0'] },
      heap: { sharedInstructionCount: 0 },
      openFiles: ['workload.dat']
    },
    heldResources: [],
    waitingForResource: null,
    nextThreadIndex: 0,
    threads: Array.from({ length: specification.threads }, (_, threadIndex) => ({
      threadId: specification.pid * 10 + threadIndex + 1,
      registers: {
        programCounter: 0,
        stackPointer: 4096,
        general: { AX: 0, BX: 1, R0: 0, R1: 0 },
        flags: { zero: 1, carry: 0, interrupt: 1 }
      },
      privateStack: []
    }))
  };
}
