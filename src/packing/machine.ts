import { getPart } from './catalog'
import {
  bound,
  HIGH,
  HOME,
  moveTool,
  startFrame,
  TABLE,
  toggleGrip,
  type Frame,
  type Layout,
  type MachineStep,
  type Point,
  type Take,
} from './model'

export const MACHINE_LAYOUT: Layout = {
  scene: 'machine',
  part: [-0.35, 0.045],
  angle: 0,
  bin: [-0.135, 0.09],
}
export const RUN_SECONDS = 5
export const CHAMBER = { x: 0.075, z: 0.014, floor: TABLE + 0.035 }
export const DOOR_TRAVEL = 0.168
export const TRAY_HEIGHT = 0.012
export const START_BUTTON: Point = [0.275, TABLE + 0.105, 0.17]

export function handlePosition(door: number): Point {
  return [CHAMBER.x + door * DOOR_TRAVEL, TABLE + 0.148, CHAMBER.z + 0.04]
}

export function machineStep(frame: Frame, time: number): MachineStep {
  const { step, startedAt } = frame.machine!
  return step === 'running' && startedAt !== null && time >= startedAt + RUN_SECONDS
    ? 'reopen'
    : step
}

export const machineInstructions = {
  open: 'Open the machine door',
  pick: 'Grasp the incoming part',
  load: 'Load the chamber',
  close: 'Close the machine door',
  start: 'Press the start button',
  running: 'Machine running',
  reopen: 'Open the machine door',
  retrieve: 'Retrieve the finished part',
  unload: 'Place the part on the output tray',
  done: 'Cycle complete',
}

export function phaseOf(step: MachineStep) {
  if (step === 'open' || step === 'pick' || step === 'load') return 'Load'
  if (step === 'close' || step === 'start' || step === 'running') return 'Run'
  return 'Unload'
}

export function machineCommand(frame: Frame, layout: Layout, time: number) {
  const state = frame.machine!
  const step = machineStep(frame, time)
  let target: Point
  let reach: string
  let contact: string
  let yaw = frame.yaw
  switch (step) {
    case 'open':
    case 'close':
    case 'reopen':
      target = handlePosition(state.onHandle ? Number(step !== 'close') : state.door)
      reach = 'Reach door handle'
      contact = state.onHandle
        ? step === 'close'
          ? 'Slide door closed'
          : 'Slide door open'
        : 'Grip handle'
      yaw = 0
      break
    case 'pick':
    case 'retrieve':
      target = frame.part
      reach = 'Reach part'
      contact = 'Grasp part'
      yaw = frame.partYaw
      break
    case 'load':
    case 'unload': {
      const chamber = step === 'load'
      const [x, z] = chamber ? [CHAMBER.x, CHAMBER.z] : layout.bin
      const surface = chamber ? CHAMBER.floor : TABLE + TRAY_HEIGHT
      target = [
        x + frame.tip[0] - frame.part[0],
        surface + getPart(layout.partId).restHeight + frame.tip[1] - frame.part[1],
        z + frame.tip[2] - frame.part[2],
      ]
      reach = chamber ? 'Reach chamber' : 'Reach output tray'
      contact = chamber ? 'Release in chamber' : 'Release on tray'
      break
    }
    case 'start':
      target = START_BUTTON
      reach = 'Reach start button'
      contact = 'Press Start'
      break
    default:
      return null
  }
  const aligned = Math.abs(Math.sin(yaw - frame.yaw)) < 0.5
  const atContact =
    state.onHandle || (aligned && Math.hypot(...target.map((n, i) => n - frame.tip[i])) < 0.012)
  return { target, yaw, atContact, label: atContact ? contact : reach }
}

// The held handle constrains the wrist to the rail. Reaching the stop releases it.
export function moveMachineTool(frame: Frame, position: Point, yaw: number, layout: Layout) {
  const state = frame.machine!
  if (!state.onHandle) return moveTool(frame, position, yaw, layout.partId)
  const door = bound((position[0] - CHAMBER.x) / DOOR_TRAVEL, 0, 1)
  const closing = state.step === 'close'
  const arrived = closing ? door < 0.001 : door > 0.999
  const nextDoor = arrived ? Number(!closing) : door
  const step = arrived
    ? closing
      ? 'start'
      : state.step === 'reopen'
        ? 'retrieve'
        : 'pick'
    : state.step
  return {
    ...frame,
    tip: handlePosition(nextDoor),
    yaw: 0,
    closed: !arrived,
    machine: { ...state, door: nextDoor, step, onHandle: !arrived },
  } satisfies Frame
}

export function contactMachine(frame: Frame, layout: Layout, time: number): Frame {
  const state = frame.machine!
  const command = machineCommand(frame, layout, time)
  if (!command?.atContact || state.onHandle) return frame
  const step = machineStep(frame, time)
  if (step === 'open' || step === 'reopen' || step === 'close') {
    return {
      ...frame,
      tip: handlePosition(state.door),
      closed: true,
      machine: { ...state, step, onHandle: true },
    }
  }
  if (step === 'start') {
    return {
      ...frame,
      tip: [START_BUTTON[0], START_BUTTON[1] - 0.006, START_BUTTON[2]],
      machine: { ...state, step: 'running', startedAt: time },
    }
  }
  if (step === 'pick' || step === 'retrieve') {
    const next = toggleGrip(frame, layout.bin, layout.partId)
    return next.holding
      ? { ...next, machine: { ...state, step: step === 'pick' ? 'load' : 'unload' } }
      : frame
  }
  if (step === 'load' || step === 'unload') {
    const y =
      (step === 'load' ? CHAMBER.floor : TABLE + TRAY_HEIGHT) + getPart(layout.partId).restHeight
    return {
      ...frame,
      closed: false,
      holding: false,
      part: [frame.part[0], y, frame.part[2]],
      machine: { ...state, step: step === 'load' ? 'close' : 'done' },
    }
  }
  return frame
}

// Approach vertically so a guided reach clears the housing and the output tray.
export function approach(target: Point, tip: Point): Point[] {
  return [[tip[0], HIGH, tip[2]], [target[0], HIGH, target[2]], target]
}

function referenceCycle(): Take {
  const layout = MACHINE_LAYOUT
  let frame = startFrame(layout)
  const frames = [frame]
  function add(next: Frame, t: number) {
    frame = { ...next, t }
    frames.push(frame)
  }
  function move(point: Point, yaw: number) {
    const distance = Math.hypot(...point.map((n, i) => n - frame.tip[i]))
    add(moveMachineTool(frame, point, yaw, layout), frame.t + Math.max(0.1, distance / 0.42))
  }
  for (const step of [
    'open',
    'pick',
    'load',
    'close',
    'start',
    'reopen',
    'retrieve',
    'unload',
  ] as const) {
    if (step === 'reopen') add(frame, frame.machine!.startedAt! + RUN_SECONDS)
    const cmd = machineCommand(frame, layout, frame.t)!
    for (const point of approach(cmd.target, frame.tip)) move(point, cmd.yaw)
    const t = frame.t + 0.18
    add(contactMachine(frame, layout, t), t)
    if (frame.machine!.onHandle) move(handlePosition(Number(step !== 'close')), 0)
    if (step === 'start') move([frame.tip[0], frame.tip[1] + 0.055, frame.tip[2]], frame.yaw)
  }
  for (const point of approach(HOME, frame.tip)) move(point, 0)
  return { id: 'machine-cycle', name: 'Reference cycle', sample: true, layout, frames }
}

export const MACHINE_SAMPLE = referenceCycle()
