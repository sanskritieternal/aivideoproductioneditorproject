# SYS_AUTONOMOUS

## What it is for

Run several projects one after another, and run Studio Agent steps with approval.

Takes chosen projects from their script folder to finished media one after another, waiting for the person when set to or when something goes wrong.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_AUTONOMOUS-01 | Autonomous run: queue projects, pause for OK, wait on problems, stop one or all, relink script folder, save output and report | Fully implemented | KEEP | Traced to the queue and project runner; it waits instead of moving past a failure. | src/hooks/useAutonomousRun.ts |
| FT-SYS_AUTONOMOUS-02 | Studio Agent actions with approve, reject, take control, stop and approval scope | Partially implemented | IMPROVE | Most steps count as verified without any check, and the model can approve itself. | src/hooks/useStudioAgentRuntime.ts, src/components/StudioAgentStrip.tsx |
| FT-SYS_AUTONOMOUS-03 | Run selected projects one after another, add more while running | Fully implemented | KEEP | The queue has parking, retries, hold, release and tests. | src/services/autonomousQueue.ts:94, src/hooks/useAutonomousRun.ts:120-190 |
| FT-SYS_AUTONOMOUS-04 | Find or ask for each project's script folder and import it | Fully implemented | KEEP | Asks only when the project has neither shots nor script files. | src/services/autonomousScriptFolder.ts:13, src/services/autonomousProject.ts |
| FT-SYS_AUTONOMOUS-05 | Make concept pictures, frames and clips that are still missing | Partially implemented | IMPROVE | Works, but skips the spending limit and does not re-check the open project. | src/services/autonomousProject.ts:144, src/services/autonomousProject.ts:181 |
| FT-SYS_AUTONOMOUS-06 | Record voice, build soundtrack, assemble rough cut, render final video | Fully implemented | KEEP | Each asks what is pending first and holds on a problem; checked by reading only. | src/services/autonomousFinish.ts:53,102,173 |
| FT-SYS_AUTONOMOUS-07 | Pause for my OK, Pause, Resume and Stop, per run or per project | Partially implemented | IMPROVE | Stop and Pause act only between groups of 8 shots. | src/hooks/useAutonomousRun.ts:128-195, src/services/autonomousProject.ts:181 |
| FT-SYS_AUTONOMOUS-08 | Save the results and a run report next to the script | Fully implemented | KEEP | Each run gets its own folder. | src/hooks/useAutonomousRun.ts exportOutput, src/services/autonomousOutput.ts:6 |

## How data moves

- Script folder to project to media to an Output folder next to the script; agent steps call App handlers.
- Project paths come from the Projects page; script folder links are kept in local storage; the runner calls the project tools, which write into the open project and save it; output files and run_report.md go to the Output folder beside the script. Queue state lives in memory only.

## Works well, keep

- Problems hold the run
- Each run writes to its own output folder
- Each step only does what is missing, so a retry carries on
- It does not export past a returned problem
- It refuses to start when the editor could not switch to the project

## In use

- Waiting reasons are shown beside Resume on the Projects page and as notices
- The default pauses before each step

## Missing

- A real success check for paid agent steps
- An estimate of items and cost before the run starts
- A Stop that halts the shot group in progress
- A queue that survives closing the editor, if that is not handled elsewhere

## Improvements, best first

- Remove the model's approve tool
- Pass a cancel signal into every generation call
- Check the open project before every step, group and export
- One spending check for every paid render
- Turn thrown errors into held problems

## Tests

- Queue and project runner are tested; the two hooks are not.
- autonomousProject, Queue, Finish, Lock, Output and ScriptFolder have tests. They cover order, holds, retries and the wrong project at open. They do not cover Stop inside a group, a project switch after a hold, or the spending limit on shots.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0009 | P0 | Autonomous run can carry on inside another project after it waited for your OK or for a problem | confirmed | src/services/autonomousProject.ts:123 |
| F-0082 | P1 | Stop (and Pause) on an Autonomous run lets the current group of up to 8 shots keep generating and billing | partly right | src/services/autonomousProject.ts:181 |
| F-0399 | P2 | The assistant can approve its own paid Studio Agent step | one reader only | src/App.tsx:8001 |
| F-0400 | P2 | An Autonomous step that throws an error does not wait for you; the project is retried, parked, and the next one starts | one reader only | src/services/autonomousProject.ts:212 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
