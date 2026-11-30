//contains the story <--> os term

const VIEW_TRANSLATIONS = {
  os: {
    formatProcessName: processId => `P${processId}`,
    formatResourceName: resourceName => resourceName,
    title: 'TalyerOS',
    projectTitle: 'TalyerOS - CPU Scheduling',
    projectDescription: 'See how the Operating System decides which process runs on the CPU. Simulate First-Come, First-Served, Shortest Job First, Round Robin, and Priority in real time.',
    algorithm: 'Algorithm', quantum: 'Quantum', quantumTitle: 'Time slice for Round Robin. Also used by algorithm comparison.',
    generatorTitle: 'Generate Processes', processCount: 'Number of Processes', workloadPreset: 'Workload Preset',
    workloads: { cpuonly: 'CPU Only', cpu: 'CPU Heavy', balanced: 'Balanced', io: 'I/O Heavy' },
    arrivalRange: 'Arrival Range', burstRange: 'Burst Time Range', min: 'Min:', max: 'Max:',
    arrivalMinTitle: 'Minimum arrival time', arrivalMaxTitle: 'Maximum arrival time',
    burstMinTitle: 'Minimum CPU burst time', burstMaxTitle: 'Maximum CPU burst time',
    generateButton: 'Generate Processes',
    specHeaders: {
      pid: 'PID', arrival: 'Arrival', cpu: 'Burst', priority: 'Priority',
      ioBurstCount: 'I/O #', ioDuration: 'I/O len.',
      ioTitle: 'Number of times the process waits for I/O', ioDurationTitle: 'Length of each I/O burst'
    },
    algorithmOptions: { fcfs: 'FCFS', sjf: 'SJF', rr: 'Round Robin', priority: 'Priority' },
    algorithmNames: { fcfs: 'FCFS', sjf: 'SJF', rr: 'Round Robin', priority: 'Priority' },
    decisions: {
      fcfs: (processName, readyProcessCount) =>
        `${processName} was first in line (${readyProcessCount} waiting), so FCFS picks it.`,
      sjf: (processName, burstDescription, burstLength, readyProcessCount) =>
        `${processName} has the shortest ${burstDescription} (${burstLength}) out of ${readyProcessCount} waiting.`,
      rr: (processName, timeQuantum) =>
        `${processName} is next in the circle. It gets at most ${timeQuantum} time units, then goes to the back.`,
      priority: (processName, priorityLevel, readyProcessCount) =>
        `${processName} has priority ${priorityLevel}, the most important among ${readyProcessCount} waiting (1 = highest).`
    },
    storyView: 'Story View', osView: 'OS View',
    gantt: 'Gantt Chart', cpu: 'CPU', states: 'Process State Diagram',
    ready: 'Ready Queue', blocked: 'I/O (Blocked)', done: 'Completed',
    grid: 'Process Table', check: 'PCB / TCB', explain: 'Explanation', log: 'Kernel Log',
    burst: 'CPU burst', remaining: 'time remaining', shift: 'quantum', ctx: 'Context switches', thread: 'Thread',
    KERNEL: 'KERNEL MODE', USER: 'USER MODE', IDLE: 'IDLE', noProcess: 'no process running',
    NEW: 'New', READY: 'Ready', RUNNING: 'Running', WAITING: 'Waiting (I/O)',
    RESOURCE_WAITING: 'Waiting (Resource)', TERMINATED: 'Terminated',
    emptyQueue: 'empty', moreWord: 'more', earlierWord: 'earlier',
    showingFirst: 'showing the first', ofWord: 'of',
    selectProcess: 'Click a row in the table.',
    tableHeaders: {
      pid: 'PID', state: 'State', arrival: 'Arr', burst: 'Burst', remaining: 'Left', priority: 'Pri',
      ioBurstCount: 'I/O', ioTitle: 'Number of I/O bursts', completion: 'Completion', turnaround: 'Turnaround', waiting: 'Waiting', response: 'Response'
    },
    metrics: {
      time: 'time', finished: 'Done', waiting: 'Avg waiting', turnaround: 'Avg turnaround',
      response: 'Avg response', context: 'Context switches', utilization: 'CPU use'
    },
    inspector: {
      priority: 'priority', arrival: 'arrival', burst: 'Burst time', remaining: 'time remaining',
      ioBurstCount: 'I/O burst(s)', ioEach: 'I/O length', parent: 'Parent', none: 'none',
      pc: 'PC register', thread: 'Thread', privateStack: 'private stack', shared: 'Shared resources',
      sp: 'SP register', registers: 'Registers', flags: 'Flags', code: 'code', heap: 'heap',
      files: 'open files', sharedInstructions: 'shared instruction count', held: 'Locks held',
      noLocks: 'none', modelNote: 'Toy CPU model: one simulated instruction runs per CPU time unit. PC is an instruction index, not a memory address.',
      resourceNote: 'Threads in this process share code, heap, and file descriptors; each thread has its own registers and stack. A child starts with independent runtime and heap data.',
      childNote: 'Create a child by cloning this process’s workload. Its runtime and memory start independently; the timeline resets.'
    },
    explanation: {
      create_process: 'A new process arrived, so the kernel built its PCB and put it in the ready queue.',
      dispatch: 'The scheduler picked this process from the ready queue.',
      io_request: 'Its CPU burst ended and the next burst is I/O, so it is blocked and the CPU is free again.',
      io_done: 'The I/O finished, so it leaves the blocked queue and returns to READY.',
      yield: 'Its time quantum ran out and others are waiting, so it goes to the back of the ready queue.',
      terminate: 'All of its bursts are done, so the kernel frees its PCB and moves it to the completed queue.',
      resource_wait: 'The process requested a shared lock that another process holds, so it waits until the lock is released.',
      resource_acquired: 'The requested shared lock was handed to this process, so it can return to the ready queue.',
      resource_released: 'The process released a shared lock; a waiting process may now acquire it.',
      deadlock_detected: 'The wait-for graph contains a cycle: every process in the cycle is waiting for a resource held by another.'
    },
    arrows: {
      create_process: 'admit', dispatch: 'dispatch', yield: 'timeout', terminate: 'exit',
      io_request: 'wait for I/O', io_done: 'I/O done', resource_wait: 'wait for lock',
      resource_acquired: 'lock acquired'
    },
    kernelLogMessages: {
      create_process: 'create_process() → {n}',
      create_thread: 'create_thread() {x} for {n}',
      dispatch: 'dispatch: {n} READY → RUNNING',
      io_request: 'io_request(): {n} RUNNING → WAITING',
      io_done: 'I/O interrupt: {n} WAITING → READY',
      yield: 'yield(): {n} RUNNING → READY (quantum over)',
      terminate: 'terminate_process(): {n} → TERMINATED',
      resource_acquired: '{n} acquired {x}',
      resource_wait: '{n} waits for {x}',
      resource_released: '{n} released {x}',
      deadlock_detected: 'Deadlock detected: {x}'
    },
    resourceWait: 'Waiting (Resource)', deadlockDemoButton: 'Load Deadlock Demo',
    deadlockDemoTitle: 'Replaces the current workload with two processes arranged to deadlock.',
    deadlockMessage: 'Deadlock detected: {cycle}. Release Lock A to hand it to a waiting process and resume.',
    resolveDeadlockButton: 'Release Lock A', createChildButton: 'Create Child Process',
    compare: 'Compare Algorithms', backToSimulation: 'Back to Simulation',
    comparison: {
      title: 'Performance metrics', note: 'Bars are scaled within each metric; exact values are shown beside them.',
      timelines: 'Scheduling timelines', computing: 'Computing…',
      turnaround: 'Avg. turnaround time', waiting: 'Avg. waiting time', response: 'Avg. response time',
      context: 'Context switches', utilization: 'CPU utilization', totalTime: 'Total time'
    },
    controls: {
      hideGenerator: 'Hide process generator', showGenerator: 'Show process generator'
    }
  },
  story: {
    formatProcessName: processId => `Car # ${processId}`,
    formatResourceName: resourceName => resourceName.replace('Lock', 'Repair Bay'),
    title: 'TalyerOS - Car Repair Shop',
    projectTitle: 'TalyerOS - Car Repair Shop Scheduling',
    projectDescription: 'See how the service manager assigns cars to mechanics and repair bays. Compare first come, first served, shortest repair first, rotating mechanic shifts, and priority-based service.',
    algorithm: 'Dispatch Rule', quantum: 'Mechanic’s shift', quantumTitle: 'A mechanic’s shift time for rotating-shift scheduling.',
    generatorTitle: 'Check In Cars', processCount: 'Number of Cars', workloadPreset: 'Repair Job Mix',
    workloads: { cpuonly: 'No New Parts Waits', cpu: 'Labor-Heavy', balanced: 'Mixed Jobs', io: 'New Parts-Wait-Heavy' },
    arrivalRange: 'Check-In Time Range', burstRange: 'Repair-Labor Time Range', min: 'Min:', max: 'Max:',
    arrivalMinTitle: 'Earliest car check-in time', arrivalMaxTitle: 'Latest car check-in time',
    burstMinTitle: 'Minimum repair-labor time', burstMaxTitle: 'Maximum repair-labor time',
    generateButton: 'Check In Cars',
    specHeaders: {
      pid: 'Car #', arrival: 'Check-In', cpu: 'Repair Labor', priority: 'Urgency',
      ioBurstCount: 'New Parts Orders', ioDuration: 'Wait time for new parts',
      ioTitle: 'Number of parts orders for the repair', ioDurationTitle: 'Wait time for each parts order'
    },
    algorithmOptions: { fcfs: 'FCFS: check-in order', sjf: 'SJF: shortest repair', rr: 'Rotating shifts (RR)', priority: 'Urgency first' },
    algorithmNames: {
      fcfs: 'First Come, First Served (FCFS)', sjf: 'Shortest Repair First (SJF)',
      rr: 'Rotating Work Slots (Round Robin)', priority: 'Urgency-Based Service (Priority)'
    },
    decisions: {
      fcfs: (processName, readyProcessCount) =>
        `${processName} was checked in first among ${readyProcessCount} cars in the service lane, so it gets the bay next.`,
      sjf: (processName, burstDescription, burstLength, readyProcessCount) =>
        `${processName} has the least ${burstDescription} (${burstLength}) among ${readyProcessCount} cars waiting for a bay.`,
      rr: (processName, timeQuantum) =>
        `${processName} is next in the mechanic rotation and gets up to ${timeQuantum} work-slot time units before returning to the service lane.`,
      priority: (processName, priorityLevel, readyProcessCount) =>
        `${processName} has the highest service urgency (level ${priorityLevel}) among ${readyProcessCount} cars waiting; level 1 is most urgent.`
    },
    storyView: 'Story View', osView: 'OS View',
    gantt: 'Bay Timeline', cpu: 'Repair Bay', states: 'Work Cycle',
    ready: 'Waiting Lane', blocked: 'New Parts-Waiting Area', done: 'Pickup-up Cars',
    grid: 'Job Board', check: 'Work Order / Mechanic Task', explain: 'Manager’s Note', log: 'Manager’s Log',
    burst: 'repair labor', remaining: 'labor remaining', shift: 'work slot', ctx: 'bay handoffs', thread: 'Mechanic task',
    KERNEL: 'MANAGER ASSIGNING WORK', USER: 'MECHANIC WORKING', IDLE: 'BAY AVAILABLE', noProcess: 'no car being repaired',
    NEW: 'Checked In', READY: 'In Waiting Lane', RUNNING: 'Being Repaired',
    WAITING: 'Waiting for New Parts',
    RESOURCE_WAITING: 'Waiting for a Shared Resource',
    TERMINATED: 'Picked Up',
    emptyQueue: 'no cars here', moreWord: 'more', earlierWord: 'earlier jobs',
    showingFirst: 'showing the first', ofWord: 'of',
    selectProcess: 'Select a job on the board to view its work order and mechanic task card.',
    tableHeaders: {
      pid: 'Car #', state: 'Repair Status', arrival: 'Check-In', burst: 'Repair Labor',
      remaining: 'Labor Left', priority: 'Urgency', ioBurstCount: 'New parts Orders', ioTitle: 'Parts orders required for this work order', completion: 'Pickup Time',
      turnaround: 'Check-In to Pickup', waiting: 'Waiting for Service / Parts', response: 'Time to First Repair'
    },
    metrics: {
      time: 'Time', finished: 'Jobs Complete', waiting: 'Avg wait for service / parts',
      turnaround: 'Avg check-in to pickup', response: 'Avg time to first repair',
      context: 'Car swap in the bay', utilization: 'Bay utilization'
    },
    inspector: {
      priority: 'service urgency', arrival: 'check-in time', burst: 'Repair labor', remaining: 'labor remaining',
      ioBurstCount: 'new parts order(s)', ioEach: 'wait time for new parts', parent: 'Related work order', none: 'none',
      pc: 'Next repair step', thread: 'Mechanic task', privateStack: 'mechanic’s private notes',
      sp: 'Private stack position', registers: 'Task registers', flags: 'Status flags',
      shared: 'Shared shop resources', code: 'repair manual', heap: 'shop tools and resources',
      files: 'service records', sharedInstructions: 'shared work steps', held: 'Reserved resources',
      noLocks: 'none',
      modelNote: 'Toy work model: one simulated instruction runs per labor time unit. The next-step value is an instruction index, not a memory address.',
      resourceNote: 'Mechanic tasks share the work order’s manual, ledger, and service records; each task has its own registers and private notes. A child work order gets independent progress and ledger data.',
      childNote: 'Create a child work order by duplicating this job. Its progress and private resources start separately; the timeline resets.'
    },
    explanation: {
      create_process: 'A car checked in, so the service manager opened a work order and placed it in the service lane.',
      dispatch: 'The service manager assigned this car from the service lane to the repair bay.',
      io_request: 'The mechanic ordered a part that is not in stock, so the car is waiting in the parts area and the bay is available.',
      io_done: 'The parts arrived, so the car leaves the parts area and returns to the service lane.',
      yield: 'The mechanic’s work slot ended while other cars were waiting, so this car returns to the end of the service lane.',
      terminate: 'All repairs are complete, so the work order is closed and the car is picked up.',
      resource_wait: 'The work order needs a shared repair bay currently reserved by another car, so it waits.',
      resource_acquired: 'The shared repair bay has been handed over, so this job can return to the service lane.',
      resource_released: 'This work order released a shared repair bay for another waiting car.',
      deadlock_detected: 'The resource waiting cycle is a lockup: each car is waiting for a repair bay reserved by another.'
    },
    arrows: {
      create_process: 'check in', dispatch: 'assign to bay', yield: 'slot ended', terminate: 'repair done',
      io_request: 'needs new parts', io_done: 'new parts delivered', resource_wait: 'wait for bay',
      resource_acquired: 'bay handed over'
    },
    kernelLogMessages: {
      create_process: '{n} checked in; work order opened',
      create_thread: '{x} mechanic task(s) assigned to {n}',
      dispatch: '{n} assigned to the repair bay',
      io_request: 'Parts ordered for {n}; moved to parts-waiting area',
      io_done: 'Parts delivered for {n}; returned to service lane',
      yield: 'Work slot ended: {n} returned to the service lane',
      terminate: '{n} repairs finished; car is picked up',
      resource_acquired: '{n} reserved {x}',
      resource_wait: '{n} waits for {x}',
      resource_released: '{n} released {x}',
      deadlock_detected: 'LOCKUP detected: {x}'
    },
    resourceWait: 'Waiting for a Shared Resource', deadlockDemoButton: 'Load Lockup Demo',
    deadlockDemoTitle: 'Replaces the current jobs with two work orders arranged to lock each other out.',
    deadlockMessage: 'Lockup detected: {cycle}. Free a repair bay to let the waiting work continue.',
    resolveDeadlockButton: 'Free a Repair Bay', createChildButton: 'Create Child Work Order',
    compare: 'Compare Dispatch Rules', backToSimulation: 'Back to Simulation',
    comparison: {
      title: 'Shop Performance', note: 'Bars are scaled per metric; exact values are shown above each bar.',
      timelines: 'Repair-Bay Schedules', computing: 'Preparing shop schedules…',
      turnaround: 'Avg. check-in to pickup', waiting: 'Avg. wait for service / parts',
      response: 'Avg. time to first repair', context: 'Bay handoffs',
      utilization: 'Bay utilization', totalTime: 'Total shop schedule time'
    },
    controls: {
      hideGenerator: 'Hide car check-in panel', showGenerator: 'Show car check-in panel'
    }
  }
};
