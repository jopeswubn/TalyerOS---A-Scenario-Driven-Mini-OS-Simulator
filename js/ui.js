// connects the simulation to the screen.

const getElement = elementId => document.getElementById(elementId);
let processSpecifications = []; //process specification 
let simulator = null;
let playbackTimer = null;
let completionChunkTimer = null;
let currentView = 'os';
let translations = VIEW_TRANSLATIONS.os;
let furthestSimulationTime = 0;   //fursthest time reached for time slider (gantt chart)
let selectedProcessId = null;
let selectedLogEntry = null;      //the clicked log line 
let processCardIsOpen = false;    //click, opens pcb/tcb
let layoutMode = 'simple';        //simple = scrolling page, full = one-screen dashboard
let renderedLogSource = null;
let renderedLogEntryCount = 0;
let renderedLogView = null;
let selectedLogElement = null;
let ganttHistory = [];
const TIME_UNIT_WIDTH = 26; //width of one time unit in the gantt chart
const getProcessColor = processId => processId < 0 ? '#2b3140' : `hsl(${(processId * 47) % 360} 65% 45%)`;
const PROCESS_STATE_COLORS = {
  NEW: '#6b7280', READY: '#b8901a', RUNNING: '#2e9e5b',
  WAITING: '#3a7bd5', RESOURCE_WAITING: '#9b59b6', TERMINATED: '#f0473a'
};
const formatDecimal = value => value.toFixed(1);
const getTranslation = translationKey =>
  translations[translationKey] !== undefined ? translations[translationKey] : translations.controls[translationKey];

// fills the algorithm dropdown options
for (const algorithmKey in SCHEDULING_ALGORITHMS) {
  const option = new Option(VIEW_TRANSLATIONS.os.algorithmOptions[algorithmKey], algorithmKey);
  option.title = VIEW_TRANSLATIONS.os.algorithmNames[algorithmKey];
  getElement('algorithm').add(option);
}

// Process state diagram
const LIFECYCLE_NODE_COORDINATES = {
  NEW: [5, 42, 110, 36], READY: [165, 42, 110, 36], RUNNING: [365, 42, 110, 36],
  TERMINATED: [525, 42, 110, 36], WAITING: [265, 100, 110, 36],
  RESOURCE_WAITING: [430, 100, 175, 36]
};
// arrow key
const LIFECYCLE_TRANSITIONS = {
  create_process: ['M115,60H165', 140, 52, 'middle'], dispatch: ['M275,60H365', 320, 52, 'middle'],
  yield: ['M420,42C420,4 220,4 220,42', 320, 30, 'middle'], terminate: ['M475,60H525', 500, 52, 'middle'],
  io_request: ['M395,78Q395,118 375,118', 400, 104, 'start'],
  io_done: ['M265,118Q220,118 220,78', 212, 104, 'end'],
  resource_wait: ['M455,78Q485,92 500,100', 505, 91, 'start'],
  resource_acquired: ['M450,136C410,162 250,162 220,78', 340, 158, 'middle']
};
function buildProcessStateDiagram() {
  const createArrowMarker = (markerId, fillColor) =>
    `<marker id="${markerId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0L10,5L0,10z" style="fill:${fillColor}"/></marker>`;
  getElement('lifecycleDiagram').innerHTML =
    `<defs>${createArrowMarker('lifecycle-arrow-marker', '#4b5366')}${createArrowMarker('lifecycle-active-arrow-marker', 'var(--accent)')}</defs>` +
    Object.entries(LIFECYCLE_TRANSITIONS).map(([transitionName, [pathData, labelX, labelY, textAnchor]]) =>
      `<path id="lifecycle-arrow-${transitionName}" class="lifecycleArrow" d="${pathData}"/><text id="lifecycle-label-${transitionName}" class="lifecycleLabel" x="${labelX}" y="${labelY}" text-anchor="${textAnchor}"></text>`).join('') +
    PROCESS_STATES.map(processState => {
      const [x, y, width, height] = LIFECYCLE_NODE_COORDINATES[processState];
      return `<rect id="lifecycle-node-${processState}" class="lifecycleNode" x="${x}" y="${y}" width="${width}" height="${height}" rx="8"/>
        <text id="lifecycle-name-${processState}" class="lifecycleName" x="${x + width / 2}" y="${y + 14}"></text><text id="lifecycle-count-${processState}" class="lifecycleCount" x="${x + width / 2}" y="${y + height - 6}"></text>`;
    }).join('');
}
buildProcessStateDiagram();

// ===== process generator =====
// the workload decides what share of processes have i/o bursts and how many each gets
// cpu heavy = 10%
// balanced = 50%
// i/o heavy = 90%
// cpu only  = 0
function generateProcesses() {
  const processCount = Math.max(1, +getElement('amountOfProcesses').value || 1);
  const workloadType = getElement('workLoadSet').value;
  // min/max ranges: swaps if the input is wrong
  const readAndNormalizeRange = (minimumInputId, maximumInputId, lowerBound) => {
    let minimum = Math.max(lowerBound, Math.floor(+getElement(minimumInputId).value) || lowerBound);
    let maximum = Math.max(lowerBound, Math.floor(+getElement(maximumInputId).value) || lowerBound);
    if (minimum > maximum) [minimum, maximum] = [maximum, minimum];
    getElement(minimumInputId).value = minimum;
    getElement(maximumInputId).value = maximum;
    return [minimum, maximum];
  };
  const [minimumArrival, maximumArrival] = readAndNormalizeRange('arrivalMin', 'arrivalMax', 0);
  const [minimumBurst, maximumBurst] = readAndNormalizeRange('burstMin', 'burstMax', 1);
  const ioShareByWorkload = { cpu: 0.1, balanced: 0.5, io: 0.9, cpuonly: 0 };
  const ioBurstRangeByWorkload = { cpu: [1, 2], balanced: [1, 3], io: [2, 5], cpuonly: [0, 0] };
  const randomizedProcessOrder = [...Array(processCount).keys()].sort(() => Math.random() - 0.5); //random processes get i/o
  const processesWithIo = new Set(
    randomizedProcessOrder.slice(0, Math.round(processCount * ioShareByWorkload[workloadType]))
  );
  processSpecifications = [];
  for (let processIndex = 0; processIndex < processCount; processIndex++) {
    const ioBurstCount = processesWithIo.has(processIndex)
      ? randomInteger(...ioBurstRangeByWorkload[workloadType])
      : 0;
    processSpecifications.push(createProcessSpecification(
      processIndex + 1,
      ioBurstCount,
      minimumArrival,
      maximumArrival,
      minimumBurst,
      maximumBurst
    ));
  }
  renderProcessSpecifications(); rebuildSimulation();
}

function renderProcessSpecifications() {
  const createNumberInputCell = (processIndex, fieldName, minimumValue) =>
    `<td><input type="number" min="${minimumValue}" value="${processSpecifications[processIndex][fieldName]}" data-index="${processIndex}" data-field="${fieldName}"></td>`;
  const headers = translations.specHeaders;
  getElement('processCustomization').innerHTML =
    `<table><tr><th style="width:26px">${headers.pid}</th><th>${headers.arrival}</th><th>${headers.cpu}</th><th>${headers.priority}</th><th title="${headers.ioTitle}">${headers.ioBurstCount}</th><th title="${headers.ioDurationTitle}">${headers.ioDuration}</th></tr>` +
    processSpecifications.map((specification, processIndex) =>
      `<tr><td>${specification.pid}</td>${createNumberInputCell(processIndex, 'arrival', 0)}${createNumberInputCell(processIndex, 'cpu', 1)}${createNumberInputCell(processIndex, 'priority', 1)}${createNumberInputCell(processIndex, 'ioBurstCount', 0)}${createNumberInputCell(processIndex, 'ioDuration', 1)}</tr>`
    ).join('') + '</table>';
}

function loadDeadlockDemo() {
  processSpecifications = [
    { pid: 1, arrival: 0, cpu: 8, priority: 1, ioBurstCount: 0, ioDuration: 1, threads: 1, parent: null },
    { pid: 2, arrival: 0, cpu: 8, priority: 2, ioBurstCount: 0, ioDuration: 1, threads: 1, parent: null }
  ];
  getElement('amountOfProcesses').value = processSpecifications.length;
  getElement('workLoadSet').value = 'cpuonly';
  renderProcessSpecifications();
  rebuildSimulation();
  simulator.triggerDeadlockDemo();
  renderSimulation();
}

function createSelectedProcessChild() {
  const parentSpecification = processSpecifications.find(specification => specification.pid === selectedProcessId);
  if (!parentSpecification || simulator.isDeadlockDemo) return;
  const childProcessId = Math.max(...processSpecifications.map(specification => specification.pid)) + 1;
  processSpecifications.push(cloneProcessSpecification(parentSpecification, childProcessId));
  getElement('amountOfProcesses').value = processSpecifications.length;
  renderProcessSpecifications();
  rebuildSimulation();
  selectedProcessId = childProcessId;
  processCardIsOpen = true;
  renderSimulation();
}

// when the user edits a value, this update the process table and restart the simulation
getElement('processCustomization').addEventListener('change', inputEvent => {
  const editedInput = inputEvent.target;
  const processIndex = editedInput.dataset.index;
  const fieldName = editedInput.dataset.field;
  if (processIndex === undefined) return;
  const minimumValue = { arrival: 0, ioBurstCount: 0 }[fieldName] ?? 1;
  const specification = processSpecifications[processIndex];
  specification[fieldName] = Math.max(minimumValue, Math.floor(+editedInput.value) || minimumValue);
  if (specification.ioBurstCount > specification.cpu - 1) {
    specification.ioBurstCount = specification.cpu - 1;
    renderProcessSpecifications();
  }
  rebuildSimulation();
});

// ==== controls =====
function rebuildSimulation() {
  pausePlayback();
  simulator = new SchedulingSimulator(processSpecifications, SCHEDULING_ALGORITHMS[getElement('algorithm').value], Math.max(1, +getElement('quantum').value || 1));
  furthestSimulationTime = 0; ganttHistory = []; selectedProcessId = null; processCardIsOpen = false; selectedLogEntry = null;
  renderSimulation();
}
// play button always shows what a click will do
function pausePlayback() { clearInterval(playbackTimer); clearTimeout(completionChunkTimer); playbackTimer = completionChunkTimer = null; getElement('playBtn').textContent = `▶ Play`; }
function advanceOneStep() {
  if (simulator.isComplete) return pausePlayback();
  simulator.advanceOneTimeUnit(); renderSimulation(true);
  if (simulator.isComplete) pausePlayback();
}

function startPlayback() {
  if (playbackTimer || simulator.isComplete) return;
  playbackTimer = setInterval(advanceOneStep, Math.max(20, 1000 / +getElement('speed').value));
  getElement('playBtn').textContent = `⏸ Pause`;
}

function runToCompletion() {
  pausePlayback(); getElement('playBtn').textContent = `⏸ Pause`;
  (function runChunk() {
    for (let timeUnit = 0; timeUnit < 300 && !simulator.isComplete; timeUnit++) {
      simulator.advanceOneTimeUnit();
    }
    renderSimulation(true);
    if (!simulator.isComplete) completionChunkTimer = setTimeout(runChunk, 0);
    else pausePlayback();
  })();
}

getElement('generateBtn').onclick = generateProcesses;
getElement('deadlockDemoBtn').onclick = loadDeadlockDemo;
getElement('createChildBtn').onclick = createSelectedProcessChild;
getElement('resolveDeadlockBtn').onclick = () => {
  if (simulator.releaseSharedResource('Lock A')) renderSimulation();
};
getElement('algorithm').onchange = getElement('quantum').onchange = rebuildSimulation;
getElement('resetBtn').onclick = rebuildSimulation;
getElement('playBtn').onclick = () => {                                  // play / pause
  if (playbackTimer || completionChunkTimer) return pausePlayback();
  if (simulator.isComplete) { simulator.rewindToTime(0); renderSimulation(true); }   //starts again the simulation
  startPlayback();
};
getElement('startBtn').onclick = () => { pausePlayback(); simulator.rewindToTime(0); renderSimulation(true); };
getElement('prevBtn').onclick = () => {
  pausePlayback();
  simulator.rewindToTime(Math.max(0, simulator.currentTime - 1));
  renderSimulation(true);
};
getElement('nextBtn').onclick = () => { pausePlayback(); advanceOneStep(); };
getElement('finishBtn').onclick = runToCompletion;
getElement('speed').oninput = () => { if (playbackTimer) { pausePlayback(); startPlayback(); } };
getElement('generatorHideShowBtn').onclick = () => {                      //  hides / shows the generator
  const generatorIsCollapsed = getElement('generator').classList.toggle('collapsed');
  getElement('main').classList.toggle('generator-hidden', generatorIsCollapsed);
  renderSimulation();
};
getElement('layoutBtn').onclick = () => {                                      // full view to simple view, vice versa
  layoutMode = layoutMode === 'full' ? 'simple' : 'full';
  document.body.classList.toggle('simple', layoutMode === 'simple');
  renderSimulation();
};
getElement('themeBtn').onclick = () => {
  const isDarkTheme = document.body.classList.toggle('dark');
  getElement('themeIcon').src = isDarkTheme ? 'images/lightModeIcon.png' : 'images/darkModeIcon.png';
  getElement('themeBtn').title = isDarkTheme ? 'Light theme' : 'Dark theme';
  getElement('themeBtn').setAttribute('aria-label', getElement('themeBtn').title);
};
getElement('pcbCloseBtn').onclick = () => { processCardIsOpen = false; renderSimulation(); };
getElement('explanationCloseBtn').onclick = () => {                            // close the explanation
  if (selectedLogElement) selectedLogElement.classList.remove('selected');
  selectedLogElement = null; selectedLogEntry = null; renderSimulation();
};
getElement('viewBtn').onclick = () => {
  currentView = currentView === 'os' ? 'story' : 'os';
  document.body.classList.toggle('story', currentView === 'story');
  renderSimulation();
};
getElement('log').onclick = event => {                                  //scheduling decision explainer
  const row = event.target.closest('.kernelLogEntry[data-index]');
  if (!row) return;
  const clickedLogEntry = simulator.kernelLog[+row.dataset.index];
  selectedLogEntry = selectedLogEntry === clickedLogEntry ? null : clickedLogEntry;
  if (selectedLogElement) selectedLogElement.classList.remove('selected');
  selectedLogElement = selectedLogEntry ? row : null;
  if (selectedLogElement) selectedLogElement.classList.add('selected');
  renderSimulation();
};
getElement('processTable').onclick = event => {
  const processRow = event.target.closest('tr[data-process-id]');
  if (!processRow) return;
  selectedProcessId = +processRow.dataset.processId;
  processCardIsOpen = true;
  renderSimulation();
};
// clicking or dragging the cantt chart rewinds the simulation to the chosen time.
let isScrubbing = false;
function seekToSimulationTime(pointerEvent) {
  const targetTime = Math.min(
    furthestSimulationTime,
    Math.max(0, Math.floor((pointerEvent.offsetX + getElement('ganttChartWrap').scrollLeft) / TIME_UNIT_WIDTH))
  );
  if (targetTime !== simulator.currentTime) {
    pausePlayback();
    simulator.rewindToTime(targetTime);
    renderSimulation();
  }
}
getElement('ganttBlock').onpointerdown = pointerEvent => {
  isScrubbing = true;
  pointerEvent.target.setPointerCapture(pointerEvent.pointerId);
  seekToSimulationTime(pointerEvent);
};
getElement('ganttBlock').onpointermove = pointerEvent => {
  if (isScrubbing) seekToSimulationTime(pointerEvent);
};
getElement('ganttBlock').onpointerup = getElement('ganttBlock').onpointercancel = () => isScrubbing = false;
getElement('ganttChartWrap').onscroll = () => simulator && drawLiveGanttTimeline();


// one labeled block for each consecutive process
function drawGanttChart(canvas, ganttData, startTime, endTime, timeUnitWidth) {
  const width = canvas.width = canvas.clientWidth;
  const height = canvas.height = canvas.clientHeight;
  const context = canvas.getContext('2d');
  const barHeight = height - 14;
  const unitWidth = timeUnitWidth || width / Math.max(1, endTime - startTime);

  context.font = '11px sans-serif';
  context.textAlign = 'center';
  for (let time = startTime; time < endTime && time < ganttData.length;) {
    let blockEnd = time;
    while (blockEnd + 1 < endTime && blockEnd + 1 < ganttData.length &&
      ganttData[blockEnd + 1] === ganttData[time]) {
      blockEnd++;
    }

    const x = (time - startTime) * unitWidth;
    const blockWidth = (blockEnd - time + 1) * unitWidth;
    context.fillStyle = getProcessColor(ganttData[time]);
    context.fillRect(x, 0, Math.max(1, blockWidth - 1), barHeight);
    if (ganttData[time] >= 0 && blockWidth >= 16) {
      context.fillStyle = '#fff';
      context.fillText(ganttData[time], x + blockWidth / 2, barHeight / 2 + 4);
    }
    time = blockEnd + 1;
  }

  context.fillStyle = '#999';
  context.textAlign = 'left';
  const labelInterval = Math.ceil(30 / unitWidth);
  for (let time = startTime; time < endTime; time++) {
    if (time % labelInterval === 0) {
      context.fillText(time, (time - startTime) * unitWidth + 1, height - 2);
    }
  }
  return unitWidth;
}

function drawLiveGanttTimeline() {
  const scrollViewport = getElement('ganttChartWrap');
  const canvas = getElement('ganttBlock');
  const ganttData = ganttHistory;
  const currentTime = simulator.currentTime;
  const width = canvas.width = scrollViewport.clientWidth;
  const height = canvas.height = canvas.clientHeight;
  const context = canvas.getContext('2d');
  canvas.style.width = `${width}px`;

  const scrollLeft = scrollViewport.scrollLeft;
  const barHeight = height - 16;
  const lastVisibleTime = Math.min(
    ganttData.length,
    Math.ceil((scrollLeft + width) / TIME_UNIT_WIDTH) + 1
  );
  let time = Math.floor(scrollLeft / TIME_UNIT_WIDTH);
  while (time > 0 && ganttData[time - 1] === ganttData[time]) time--;

  context.font = '11px sans-serif';
  context.textAlign = 'center';
  while (time < lastVisibleTime) {
    let blockEnd = time;
    while (blockEnd + 1 < ganttData.length && ganttData[blockEnd + 1] === ganttData[time]) {
      blockEnd++;
    }

    const x = time * TIME_UNIT_WIDTH - scrollLeft;
    const blockWidth = (blockEnd - time + 1) * TIME_UNIT_WIDTH;
    context.fillStyle = getProcessColor(ganttData[time]);
    context.fillRect(x, 0, Math.max(1, blockWidth - 1), barHeight);
    const visibleStart = Math.max(x, 0);
    const visibleEnd = Math.min(x + blockWidth, width);
    if (visibleEnd - visibleStart >= 16) {
      context.fillStyle = ganttData[time] >= 0 ? '#fff' : '#8b93a7';
      context.fillText(
        ganttData[time] >= 0 ? ganttData[time] : 'idle',
        (visibleStart + visibleEnd) / 2,
        barHeight / 2 + 4
      );
    }
    time = blockEnd + 1;
  }

  if (currentTime < ganttData.length) {
    context.fillStyle = 'rgba(0,0,0,.55)';
    context.fillRect(Math.max(0, currentTime * TIME_UNIT_WIDTH - scrollLeft), 0, width, barHeight);
  }
  context.fillStyle = '#fff';
  context.fillRect(currentTime * TIME_UNIT_WIDTH - scrollLeft - 1, 0, 2, barHeight + 4);
  context.font = '10px sans-serif';
  context.textAlign = 'left';
  const firstVisibleLabel = Math.floor(scrollLeft / TIME_UNIT_WIDTH);
  const lastVisibleLabel = Math.ceil((scrollLeft + width) / TIME_UNIT_WIDTH);
  for (let timeLabel = firstVisibleLabel; timeLabel <= lastVisibleLabel; timeLabel++) {
    context.fillStyle = timeLabel === currentTime ? '#fff' : '#8b93a7';
    context.fillRect(timeLabel * TIME_UNIT_WIDTH - scrollLeft, barHeight, 1, 3);
    context.fillText(timeLabel, timeLabel * TIME_UNIT_WIDTH - scrollLeft + 2, height - 3);
  }
}

function renderSimulation(followCurrentTime = false) {
  translations = VIEW_TRANSLATIONS[currentView];
  const simulation = simulator;
  const runningProcess = simulation.runningProcess;
  const statistics = simulation.getStatistics();

  if (simulation.currentTime >= furthestSimulationTime) {
    furthestSimulationTime = simulation.currentTime;
    ganttHistory = simulation.ganttTimeline;
  }
  document.querySelectorAll('[data-t]').forEach(element => {
    element.textContent = getTranslation(element.dataset.t);
  });
  document.querySelectorAll('[data-title-t]').forEach(element => {
    element.title = getTranslation(element.dataset.titleT);
  });
  document.querySelectorAll('#algorithm option').forEach(option => {
    option.textContent = translations.algorithmOptions[option.value];
    option.title = translations.algorithmNames[option.value];
  });
  document.querySelectorAll('#workLoadSet option[data-workload]').forEach(option => {
    option.textContent = translations.workloads[option.dataset.workload];
  });

  getElement('quantumWrap').title = translations.quantumTitle;
  getElement('viewBtn').textContent = currentView === 'os' ? translations.storyView : translations.osView;
  getElement('viewBtn').setAttribute('aria-label', getElement('viewBtn').textContent);
  getElement('generatorHideShowBtn').title = getElement('generator').classList.contains('collapsed')
    ? translations.controls.showGenerator
    : translations.controls.hideGenerator;
  const switchToFullView = layoutMode === 'simple';
  getElement('layoutBtn').textContent = switchToFullView ? 'Full View' : 'Simple View';
  getElement('layoutBtn').title = `Switch to ${switchToFullView ? 'Full' : 'Simple'} View (V)`;
  getElement('layoutBtn').setAttribute('aria-label', getElement('layoutBtn').title);
  getElement('playBtn').textContent = playbackTimer || completionChunkTimer ? '⏸ Pause' : '▶ Play';
  getElement('compareBtn').disabled = simulation.isDeadlockDemo;
  getElement('createChildBtn').disabled = !simulation.processes.some(process => process.pid === selectedProcessId) ||
    simulation.isDeadlockDemo;
  getElement('createChildBtn').title = translations.inspector.childNote;
  getElement('deadlockNotice').hidden = !simulation.deadlockCycle;
  if (simulation.deadlockCycle) {
    const cycleNames = simulation.deadlockCycle.map(processId => translations.formatProcessName(processId));
    getElement('deadlockMessage').textContent =
      translations.deadlockMessage.replace('{cycle}', cycleNames.join(' → '));
  }

  getElement('cpuBlock').innerHTML = runningProcess
    ? `<div class="big" style="background:${getProcessColor(runningProcess.pid)}">${translations.formatProcessName(runningProcess.pid)}</div><div>${translations.burst}: <b>${runningProcess.remainingCpuBurst}</b> (${translations.remaining}: <b>${runningProcess.remainingCpuTime}</b>)${simulation.schedulingAlgorithm.usesTimeQuantum ? `<br>${translations.shift}: <b>${simulation.remainingQuantum}</b>` : ''}</div>`
    : `<div class="big">${translations.IDLE}</div><div>${translations.noProcess}</div>`;
  getElement('mode').textContent = translations[simulation.cpuMode];
  getElement('mode').className = `mode ${simulation.cpuMode}`;

  const processCountsByState = Object.fromEntries(PROCESS_STATES.map(state => [state, 0]));
  simulation.processes.forEach(process => processCountsByState[process.state]++);
  PROCESS_STATES.forEach(processState => {
    const stateNode = getElement(`lifecycle-node-${processState}`);
    stateNode.style.fill = processCountsByState[processState] ? PROCESS_STATE_COLORS[processState] : '';
    stateNode.style.stroke = processCountsByState[processState] ? '#fff' : '';
    getElement(`lifecycle-name-${processState}`).textContent = translations[processState];
    getElement(`lifecycle-count-${processState}`).textContent = processCountsByState[processState];
  });

  const recentlyUsedTransitions = new Set();
  for (let logIndex = simulation.kernelLog.length - 1;
    logIndex >= 0 && simulation.kernelLog[logIndex].time >= simulation.currentTime - 1;
    logIndex--) {
    recentlyUsedTransitions.add(simulation.kernelLog[logIndex].type);
  }
  for (const transitionName in LIFECYCLE_TRANSITIONS) {
    getElement(`lifecycle-arrow-${transitionName}`).classList.toggle('active', recentlyUsedTransitions.has(transitionName));
    getElement(`lifecycle-label-${transitionName}`).textContent = translations.arrows[transitionName];
  }

  const visibleQueueCapacity = Math.max(
    3,
    Math.floor(getElement('readyQueue').clientWidth / (currentView === 'os' ? 52 : 84)) * 2 - 1
  );
  const renderProcessChips = (processes, formatExtraText) =>
    processes.map(process =>
      `<span class="chip" style="background:${getProcessColor(process.pid)}">${translations.formatProcessName(process.pid)}${formatExtraText ? ` ${formatExtraText(process)}` : ''}</span>`
    ).join('');
  const renderQueue = (queueName, processCount, queueContents) => {
    getElement(`${queueName}Queue`).innerHTML = queueContents || `<small>${translations.emptyQueue}</small>`;
    getElement(`${queueName}ProcessesNumber`).textContent = `(${processCount})`;
  };
  const renderOverflowLabel = (hiddenCount, label) =>
    hiddenCount > visibleQueueCapacity ? `<span class="more">${label}</span>` : '';

  renderQueue(
    'ready',
    simulation.readyQueue.length,
    renderProcessChips(simulation.readyQueue.slice(0, visibleQueueCapacity)) +
    renderOverflowLabel(simulation.readyQueue.length, `+${simulation.readyQueue.length - visibleQueueCapacity} ${translations.moreWord}`)
  );
  renderQueue(
    'blocked',
    simulation.blockedProcesses.length,
    renderProcessChips(
      simulation.blockedProcesses.slice(0, visibleQueueCapacity),
      process => `(${process.remainingIoTime})`
    ) + renderOverflowLabel(
      simulation.blockedProcesses.length,
      `+${simulation.blockedProcesses.length - visibleQueueCapacity} ${translations.moreWord}`
    )
  );
  renderQueue(
    'resourceWait',
    simulation.resourceWaitQueue.length,
    renderProcessChips(
      simulation.resourceWaitQueue.slice(0, visibleQueueCapacity),
      process => `(${translations.formatResourceName(process.waitingForResource)})`
    ) + renderOverflowLabel(
      simulation.resourceWaitQueue.length,
      `+${simulation.resourceWaitQueue.length - visibleQueueCapacity} ${translations.moreWord}`
    )
  );
  renderQueue(
    'done',
    simulation.completedProcesses.length,
    renderOverflowLabel(
      simulation.completedProcesses.length,
      `${simulation.completedProcesses.length - visibleQueueCapacity} ${translations.earlierWord}…`
    ) + renderProcessChips(simulation.completedProcesses.slice(-visibleQueueCapacity))
  );

  const ganttScrollViewport = getElement('ganttChartWrap');
  getElement('ganttChartInner').style.width =
    `${Math.max(ganttScrollViewport.clientWidth, (furthestSimulationTime + 3) * TIME_UNIT_WIDTH)}px`;
  if (followCurrentTime) {
    const currentTimePosition = simulation.currentTime * TIME_UNIT_WIDTH;
    if (currentTimePosition < ganttScrollViewport.scrollLeft ||
      currentTimePosition > ganttScrollViewport.scrollLeft + ganttScrollViewport.clientWidth - TIME_UNIT_WIDTH) {
      ganttScrollViewport.scrollLeft = Math.max(
        0,
        currentTimePosition - ganttScrollViewport.clientWidth / 2
      );
    }
  }
  drawLiveGanttTimeline();
  getElement('timeLabel').textContent = ` | Time = ${simulation.currentTime} / ${furthestSimulationTime}`;

  getElement('metrics').innerHTML = `<span>${translations.metrics.time} = <b>${simulation.currentTime}</b></span><span>${translations.metrics.finished} <b>${statistics.finishedProcessCount}/${statistics.totalProcessCount}</b></span>
    <span>${translations.metrics.waiting} <b>${formatDecimal(statistics.averageWaitingTime)}</b></span><span>${translations.metrics.turnaround} <b>${formatDecimal(statistics.averageTurnaroundTime)}</b></span>
    <span>${translations.metrics.response} <b>${formatDecimal(statistics.averageResponseTime)}</b></span><span>${translations.metrics.context} <b>${statistics.contextSwitchCount}</b></span>
    <span>${translations.metrics.utilization} <b>${formatDecimal(statistics.cpuUtilization)}%</b></span>`;

  const processTable = getElement('processTable');
  const previousScrollTop = processTable.scrollTop;
  const maximumDisplayedProcesses = 400;
  const unknownValue = '–';
  const headers = translations.tableHeaders;
  processTable.innerHTML =
    `<table class="processTable"><thead><tr><th>${headers.pid}</th><th>${headers.state}</th><th>${headers.arrival}</th><th>${headers.burst}</th><th>${headers.remaining}</th><th>${headers.priority}</th><th title="${headers.ioTitle}">${headers.ioBurstCount}</th><th>${headers.completion}</th><th>${headers.turnaround}</th><th>${headers.waiting}</th><th>${headers.response}</th></tr></thead><tbody>` +
    simulation.processes.slice(0, maximumDisplayedProcesses).map(process => {
      const isTerminated = process.state === 'TERMINATED';
      const turnaroundTime = process.finishTime - process.arrivalTime;
      return `<tr data-process-id="${process.pid}" class="${process.state} ${process.pid === selectedProcessId ? 'selected' : ''}">
        <td>${translations.formatProcessName(process.pid)}</td>
        <td>${translations[process.state]}</td><td>${process.arrivalTime}</td>
        <td>${process.totalCpuTime}</td><td>${process.remainingCpuTime}</td><td>${process.priority}</td><td>${process.ioBurstCount}</td>
        <td>${isTerminated ? process.finishTime : unknownValue}</td><td>${isTerminated ? turnaroundTime : unknownValue}</td><td>${isTerminated ? turnaroundTime - process.totalCpuTime - process.totalIoTime : unknownValue}</td>
        <td>${process.firstRunTime >= 0 ? process.firstRunTime - process.arrivalTime : unknownValue}</td></tr>`;
    }).join('') + '</tbody></table>' +
    (simulation.processes.length > maximumDisplayedProcesses
      ? `<small>…${translations.showingFirst} ${maximumDisplayedProcesses} ${translations.ofWord} ${simulation.processes.length}</small>`
      : '');
  processTable.scrollTop = previousScrollTop;

  const selectedProcess = simulation.processes.find(process => process.pid === selectedProcessId);
  const inspectorLabels = translations.inspector;
  getElement('pcbDetails').innerHTML = selectedProcess
    ? `<b>${translations.formatProcessName(selectedProcess.pid)}</b> · ${translations[selectedProcess.state]} · ${inspectorLabels.priority} ${selectedProcess.priority} · ${inspectorLabels.arrival} ${selectedProcess.arrivalTime}<br>
    ${inspectorLabels.burst} ${selectedProcess.totalCpuTime} (${inspectorLabels.remaining} ${selectedProcess.remainingCpuTime}) · ${inspectorLabels.ioBurstCount} ${selectedProcess.ioBurstCount}${selectedProcess.ioBurstCount ? `, ${inspectorLabels.ioEach} ${selectedProcess.totalIoTime / selectedProcess.ioBurstCount}` : ''}<br>
    ${inspectorLabels.parent}: ${selectedProcess.parent ? translations.formatProcessName(selectedProcess.parent) : inspectorLabels.none}<br>
    <small>${inspectorLabels.modelNote}</small><br>
    <b>${inspectorLabels.shared}:</b> ${inspectorLabels.code}: ${selectedProcess.addressSpace.program.instructions.join(' → ')} · ${inspectorLabels.heap}: ${inspectorLabels.sharedInstructions} ${selectedProcess.addressSpace.heap.sharedInstructionCount} · ${inspectorLabels.files}: ${selectedProcess.addressSpace.openFiles.join(', ')}<br>
    ${inspectorLabels.held}: ${selectedProcess.heldResources.length
      ? selectedProcess.heldResources.map(translations.formatResourceName).join(', ')
      : inspectorLabels.noLocks}<br>
    ${selectedProcess.threads.map(thread => {
      const registers = thread.registers;
      const generalRegisters = Object.entries(registers.general).map(([name, value]) => `${name}=${value}`).join(' ');
      const statusFlags = Object.entries(registers.flags).map(([name, value]) => `${name}=${value}`).join(' ');
      const stackContents = thread.privateStack.length ? thread.privateStack.join(', ') : '[empty]';
      return `<b>${inspectorLabels.thread} ${thread.threadId}</b>: ${translations[selectedProcess.state]} · ${inspectorLabels.pc} ${registers.programCounter} · ${inspectorLabels.sp} ${registers.stackPointer}<br>
        ${inspectorLabels.registers}: ${generalRegisters} · ${inspectorLabels.flags}: ${statusFlags}<br>
        ${inspectorLabels.privateStack}: ${stackContents}`;
    }).join('<br>')}<br><small>${inspectorLabels.resourceNote}</small>`
    : translations.selectProcess;
  getElement('pcbCard').hidden = !processCardIsOpen;

  const kernelLog = simulation.kernelLog;
  const formatKernelLogEntry = entry => {
    const rawDetails = entry.details === undefined ? '' : String(entry.details);
    const details = entry.type === 'deadlock_detected'
      ? rawDetails.split(' → ').map(processId => translations.formatProcessName(+processId)).join(' → ')
      : translations.formatResourceName(rawDetails);
    return translations.kernelLogMessages[entry.type]
      .replace('{n}', translations.formatProcessName(entry.processId))
      .replace('{x}', details);
  };
  const logBox = getElement('log');
  const shouldRebuildLog = renderedLogSource !== kernelLog ||
    renderedLogEntryCount > kernelLog.length ||
    renderedLogView !== currentView;
  if (renderedLogSource !== kernelLog && selectedLogEntry && !kernelLog.includes(selectedLogEntry)) {
    selectedLogEntry = null;
  }
  if (shouldRebuildLog) {
    logBox.replaceChildren();
    renderedLogEntryCount = 0;
    selectedLogElement = null;
  }

  const firstNewEntryIndex = shouldRebuildLog ? 0 : renderedLogEntryCount;
  const newLogEntries = document.createDocumentFragment();
  for (let logIndex = kernelLog.length - 1; logIndex >= firstNewEntryIndex; logIndex--) {
    const entry = kernelLog[logIndex];
    const logElement = document.createElement('div');
    logElement.className = `kernelLogEntry ${entry.type}${entry === selectedLogEntry ? ' selected' : ''}`;
    logElement.dataset.index = logIndex;
    logElement.textContent = `[TIME ${entry.time}]: ${formatKernelLogEntry(entry)}`;
    if (entry === selectedLogEntry) selectedLogElement = logElement;
    newLogEntries.appendChild(logElement);
  }
  if (shouldRebuildLog) {
    logBox.appendChild(newLogEntries);
  } else if (newLogEntries.childNodes.length) {
    logBox.insertBefore(newLogEntries, logBox.firstChild);
  }
  renderedLogSource = kernelLog;
  renderedLogEntryCount = kernelLog.length;
  renderedLogView = currentView;

  getElement('explanationCard').hidden = !selectedLogEntry;
  if (selectedLogEntry) {
    const decision = selectedLogEntry.type === 'dispatch'
      ? simulation.schedulingDecisions[selectedLogEntry.decisionIndex]
      : null;
    getElement('explanation').innerHTML =
      `<b>t${selectedLogEntry.time}: ${formatKernelLogEntry(selectedLogEntry)}</b><br>` +
      (decision
        ? decision.explainChoice(translations)
        : translations.explanation[selectedLogEntry.type]);
  }
}


// ===== compare =====
getElement('backBtn').onclick = () => {
  getElement('compare').hidden = true;
  getElement('main').hidden = false;
};

getElement('compareBtn').onclick = async () => {
  pausePlayback(); getElement('main').hidden = true; getElement('compare').hidden = false;
  const comparisonContainer = getElement('comparisonGrid');
  comparisonContainer.textContent = 'Computing…';
  const timeQuantum = Math.max(1, +getElement('quantum').value || 1);
  const algorithmResults = [];

  for (const algorithmKey in SCHEDULING_ALGORITHMS) {
    const algorithmSimulation = new SchedulingSimulator(
      processSpecifications,
      SCHEDULING_ALGORITHMS[algorithmKey],
      timeQuantum
    );
    while (!algorithmSimulation.isComplete) {
      algorithmSimulation.advanceOneTimeUnit();
    }
    algorithmResults.push({
      algorithmLabel: SCHEDULING_ALGORITHMS[algorithmKey].label,
      simulation: algorithmSimulation,
      statistics: algorithmSimulation.getStatistics()
    });
    await new Promise(resolve => setTimeout(resolve));
  }

  const metrics = [
    {
      label: 'Avg. turnaround time',
      value: result => result.statistics.averageTurnaroundTime,
      format: formatDecimal
    },
    {
      label: 'Avg. waiting time',
      value: result => result.statistics.averageWaitingTime,
      format: formatDecimal
    },
    {
      label: 'Avg. response time',
      value: result => result.statistics.averageResponseTime,
      format: formatDecimal
    },
    {
      label: 'Context switches',
      value: result => result.statistics.contextSwitchCount,
      format: String
    },
    {
      label: 'CPU utilization',
      value: result => result.statistics.cpuUtilization,
      format: value => `${formatDecimal(value)}%`,
      higherIsBetter: true
    },
    {
      label: 'Total time',
      value: result => result.simulation.currentTime,
      format: String
    }
  ];

  comparisonContainer.innerHTML = `<section class="comparisonMetrics">
    <h3>Performance metrics</h3>
    <p>Bars are scaled within each metric; exact values are shown beside them.</p>
    <div class="comparisonMetricGrid">${metrics.map(metric => {
    const values = algorithmResults.map(metric.value);
    const bestValue = metric.higherIsBetter ? Math.max(...values) : Math.min(...values);
    const maximumValue = Math.max(...values);
    return `<div class="card comparisonMetric"><h4>${metric.label}</h4>
        <div class="vBars">${algorithmResults.map((result, index) => {
      const value = values[index];
      const barHeight = maximumValue ? Math.max(2, value / maximumValue * 100) : 2;
      return `<div class="vBar">
            <strong class="${value === bestValue ? 'best' : ''}">${metric.format(value)}</strong>
            <span class="vBarTrack"><span class="vBarFill" style="height:${barHeight}%;background:${getProcessColor(index)}"></span></span>
            <span class="vBarLabel">${result.algorithmLabel}</span>
          </div>`;
    }).join('')}</div>
      </div>`;
  }).join('')}</div>
  </section>
  <section class="comparisonCharts"><h3>Scheduling timelines</h3><div class="comparisonChartGrid">
    ${algorithmResults.map((result, index) => `<div class="card"><h4>${result.algorithmLabel}</h4>
      <div class="comparisonTimelineViewport"><canvas id="comparisonTimeline-${index}"></canvas></div></div>`).join('')}
  </div></section>`;
  algorithmResults.forEach((result, index) => {
    const canvas = getElement(`comparisonTimeline-${index}`);
    const ganttData = result.simulation.ganttTimeline;
    const canvasWidth = Math.max(canvas.parentElement.clientWidth, ganttData.length * TIME_UNIT_WIDTH);
    canvas.style.width = `${canvasWidth}px`;
    drawGanttChart(canvas, ganttData, 0, ganttData.length, TIME_UNIT_WIDTH);
  });
};
window.onresize = () => simulator && renderSimulation();
// ---------- keyboard shortcuts ----------
const KEYBOARD_ACTIONS = {
  ArrowLeft: 'prevBtn',
  ArrowRight: 'nextBtn',
  ' ': 'playBtn',
  1: 'startBtn',
  0: 'finishBtn',
  r: 'resetBtn',
  x: 'viewBtn',
  v: 'layoutBtn',
  '=': 'speedUp',
  '-': 'speedDown'
};

function adjustPlaybackSpeed(delta) {
  const speedSelect = getElement('speed');
  const nextSpeedIndex = speedSelect.selectedIndex + delta;
  if (nextSpeedIndex >= 0 && nextSpeedIndex < speedSelect.options.length) {
    speedSelect.selectedIndex = nextSpeedIndex;
    speedSelect.dispatchEvent(new Event('change', { bubbles: true }));
  }
  speedSelect.blur();
}

document.addEventListener('keydown', keyboardEvent => {
  const targetTagName = keyboardEvent.target.tagName;
  const keyboardAction = KEYBOARD_ACTIONS[keyboardEvent.key];

  // Ignore typing in text fields; only ignore SELECT if the key isn't a player shortcut
  if (targetTagName === 'INPUT' || targetTagName === 'TEXTAREA') return;
  if (targetTagName === 'SELECT' && !keyboardAction) return;

  if (!keyboardAction || getElement('main').hidden ||
    keyboardEvent.ctrlKey || keyboardEvent.altKey || keyboardEvent.metaKey) return;

  keyboardEvent.preventDefault();
  if (keyboardEvent.repeat && keyboardEvent.key === ' ') return;

  if (keyboardAction === 'speedUp') {
    adjustPlaybackSpeed(1);
  } else if (keyboardAction === 'speedDown') {
    adjustPlaybackSpeed(-1);
  } else {
    getElement(keyboardAction).click();
  }
});

// Preserve any existing speed-change handler and return focus from the select.
const previousSpeedChangeHandler = getElement('speed').onchange;
getElement('speed').onchange = speedChangeEvent => {
  if (previousSpeedChangeHandler) previousSpeedChangeHandler(speedChangeEvent);
  getElement('speed').blur();
};

generateProcesses();