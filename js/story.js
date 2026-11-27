// story.js - the "Scenario Skin".
// Same simulation, two vocabularies: OS View and Story View (Car Repair Shop).
//
// STORY ↔ OS MAPPING
//   Process (PCB)        = Car + its job ticket
//   Thread (TCB)         = One mechanic task on that car (engine, tires...)
//   CPU                  = Repair bay
//   Ready queue          = Waiting lane
//   I/O wait             = Waiting for parts to be delivered
//   Time quantum         = Mechanic's shift on one car
//   Context switch       = Swapping cars in the bay
//   Kernel / User mode   = Shop manager dispatching / Mechanic working
//   System calls         = Shop manager's orders (see "sys" below)

const Views = {
  os: {
    title: 'TalyerOS', cpu: 'Active CPU', states: 'Process State Diagram', ready: 'Ready Queue', blocked: 'I/O (Blocked) Queue', done: 'Completed Queue',
    gantt: 'Gantt Chart', grid: 'Process Table', check: 'PCB / TCB', explain: 'Explanation', log: 'Kernel Log',
    burst: 'CPU burst', shift: 'quantum', ctx: 'Context switches', thread: 'Thread',
    KERNEL: 'KERNEL MODE', USER: 'USER MODE', IDLE: 'IDLE',
    NEW: 'New', READY: 'Ready', RUNNING: 'Running', WAITING: 'Waiting (I/O)', TERMINATED: 'Terminated',
    name: pid => 'P' + pid,
    explaination: {
      create_process: 'A new process arrived, so the kernel built its PCB and put it in the ready queue.',
      dispatch: 'The scheduler picked this process from the ready queue.',
      io_request: 'Its CPU burst ended and the next burst is I/O, so it is blocked and the CPU is free again.',
      io_done: 'The I/O finished, so it leaves the blocked queue and returns to READY.',
      yield: 'Its time quantum ran out and others are waiting, so it goes to the back of the ready queue.',
      terminate: 'All of its bursts are done, so the kernel frees its PCB and moves it to the completed queue.'
    },
    arrows: { create_process:'admit', dispatch:'dispatch', yield:'timeout', terminate:'exit', io_request:'wait for I/O', io_done:'I/O done' },
    sys: {
      create_process: 'create_process() → {n}',
      create_thread: 'create_thread() {x} for {n}',
      dispatch: 'dispatch: {n} READY → RUNNING',
      io_request: 'io_request(): {n} RUNNING → WAITING',
      io_done: 'I/O interrupt: {n} WAITING → READY',
      yield: 'yield(): {n} RUNNING → READY (quantum over)',
      terminate: 'terminate_process(): {n} → TERMINATED'
    }
  },
  story: {
    title: 'TalyerOS - Car Repair Shop', cpu: 'Repair Bay', states: 'Car Repair State Diagram', ready: 'Waiting Lane', blocked: 'Waiting for new parts', done: 'Picked-up Cars',
    gantt: 'Bay Timeline', grid: 'Job Board', check: 'Job Ticket (PCB) / Tasks (TCB)', explain: 'Explanation', log: 'Manager’s Log',
    burst: 'repair time', shift: 'shift', ctx: 'Car swaps', thread: 'Mechanic task',
    KERNEL: 'MANAGER MODE', USER: 'MECHANIC WORKING', IDLE: 'BAY EMPTY',
    NEW: 'Car arrives', READY: 'In waiting lane', RUNNING: 'In the bay', WAITING: 'Waiting for parts', TERMINATED: 'Picked up',
    name: pid => 'Car #' + pid,
    explaination: {
      create_process: 'A new car arrived, so the manager opened a job ticket and put it in the waiting lane.',
      dispatch: 'The manager picked this car from the waiting lane for the repair bay.',
      io_request: 'The mechanic needs a part that is not in stock, so the car waits at the parts counter and the bay is free.',
      io_done: 'The part was delivered, so the car goes back to the waiting lane.',
      yield: 'The mechanic`s shift is over and other cars are waiting, so this car goes to the back of the lane.',
      terminate: 'All repairs are done, so the ticket is closed and the car is picked up.'
    },
    arrows: { create_process:'arrives', dispatch:'to the bay', yield:'shift over', terminate:'picked up', io_request:'needs parts', io_done:'parts in' },
    sys: {
      create_process: '{n} arrives, job ticket opened',
      create_thread: '{x} mechanic task(s) assigned to {n}',
      dispatch: '{n} rolls into the repair bay',
      io_request: '{n} must wait for parts to be ordered',
      io_done: 'Parts arrived for {n}, back to the lane',
      yield: 'Shift over: {n} pushed back to the waiting lane',
      terminate: '{n} is fixed and picked up! 🎉'
    }
  }
};
