# TalyerOS Story Kernel

A browser-based CPU scheduling simulator that demonstrates processes, threads, kernel events, and scheduling algorithms. Switch between operating-system terminology and a car-repair-shop story, step through a workload, inspect process/thread details, and compare scheduling metrics.

The PCB/TCB inspector includes a toy instruction/register model, process-shared code/heap/file descriptors, per-thread stacks, a child-process workload clone action, and a lock-based deadlock demonstration with cycle detection and recovery. These are educational simulations, not emulations of a real CPU or operating system.

Each CPU time unit advances one instruction from a small repeating instruction set; the displayed PC is an instruction index, not a physical memory address. A child copies its parent’s workload settings, but starts with independent registers, stack, and address-space data rather than taking a live process snapshot. The deadlock demo deliberately stages two processes holding and requesting each other’s locks; ordinary generated workloads do not spontaneously deadlock.

## How to Run

1. Download the ZIP file and extract. 
2. Open `index.html` in a web browser. 

The project uses plain HTML, CSS, and JavaScript. No build step or package installation is required.

## Project layout

- `index.html` defines the simulator interface and loads the scripts.
- `style.css` contains the responsive layout and light/dark themes.
- `js/process.js` creates workload specifications and process/thread control blocks.
- `js/algorithms/` contains FCFS, SJF, Round Robin, and Priority scheduling strategies.
- `js/kernel.js` advances the simulation and records kernel events and scheduling statistics.
- `js/story.js` provides OS and car-repair-shop labels and explanations.
- `js/ui.js` connects the simulator to playback, charts, logs, inspection, and comparison controls.
- `images/` contains the toolbar icons.

## Key shortcuts
- Left Arrow - Previous Button
- Right Arrow - nextBtn
- Space - Play / Pause Button
- 1 - Start Button
- 0 - End Button
- r - Reset Button
- x - Story / OS View Button
- v - Simple / Full View Button
- + - Increase Speed
- - - Decrease Speed
