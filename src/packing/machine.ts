import { getPart } from './catalog'
import { PAD_BOTTOM, padOffset } from './gripper'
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
// Top face of the unpressed cap. Travel and approach clearance are in metres.
export const START_BUTTON: Point = [0.275, TABLE + 0.122, 0.17]
export const BUTTON_RADIUS = 0.021
export const BUTTON_TRAVEL = 0.012
const hoverGap = 0.018
const contactRadius = BUTTON_RADIUS - 0.006

export function pushHeight(fraction: number) {
  return (
    START_BUTTON[1] - PAD_BOTTOM + hoverGap - bound(fraction, 0, 1) * (hoverGap + BUTTON_TRAVEL)
  )
}

export function pushFraction(frame: Frame) {
  return bound((pushHeight(0) - frame.tip[1]) / (hoverGap + BUTTON_TRAVEL), 0, 1)
}

export function buttonPad(frame: Frame) {
  const [dx, , dz] = padOffset(1, frame.yaw, frame.closed)
  const x = START_BUTTON[0] - frame.tip[0],
    z = START_BUTTON[2] - frame.tip[2]
  const side = x * dx + z * dz >= 0 ? 1 : -1
  const aligned = Math.hypot(x - side * dx, z - side * dz) <= contactRadius
  return { side, aligned, height: frame.tip[1] + PAD_BOTTOM }
}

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
  start: 'Press START with one gripper tip',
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
    case 'start': {
      const pad = buttonPad(frame)
      const atContact =
        pad.aligned &&
        pad.height <= START_BUTTON[1] + hoverGap + 0.001 &&
        pad.height >= START_BUTTON[1] - (state.buttonDepth ?? 0) - 0.001
      const [dx] = padOffset(1, 0, frame.closed)
      const target: Point = [START_BUTTON[0] - dx, pushHeight(0), START_BUTTON[2]]
      return { target, yaw: 0, atContact, label: 'Align fingertip' }
    }
    default:
      return null
  }
  const aligned = Math.abs(Math.sin(yaw - frame.yaw)) < 0.5
  const atContact =
    state.onHandle || (aligned && Math.hypot(...target.map((n, i) => n - frame.tip[i])) < 0.012)
  return { target, yaw, atContact, label: atContact ? contact : reach }
}

// The held handle constrains the wrist to the rail. Reaching the stop releases it.
export function moveMachineTool(
  frame: Frame,
  position: Point,
  yaw: number,
  layout: Layout,
  time = frame.t,
): Frame {
  const state = frame.machine!
  if (!state.onHandle) {
    const next = moveTool(frame, position, yaw, layout.partId)
    if (state.step !== 'start' && state.step !== 'running') return next
    const before = buttonPad(frame),
      after = buttonPad(next)
    const surface = START_BUTTON[1] - (state.buttonDepth ?? 0)
    // Entering from the side or moving below the cap cannot push its top face.
    const above =
      before.aligned &&
      after.aligned &&
      before.side === after.side &&
      before.height >= surface - 0.00001
    const depth = above ? bound(START_BUTTON[1] - after.height, 0, BUTTON_TRAVEL) : 0
    if (depth >= BUTTON_TRAVEL - 0.000001) {
      next.tip[1] = pushHeight(1)
      if (state.step === 'start' && after.height < before.height) {
        return {
          ...next,
          machine: { ...state, buttonDepth: BUTTON_TRAVEL, startedAt: time, step: 'running' },
        }
      }
    }
    return { ...next, machine: { ...state, buttonDepth: depth } }
  }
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
  function move(point: Point, yaw: number, travelTime?: number) {
    const distance = Math.hypot(...point.map((n, i) => n - frame.tip[i]))
    const t = frame.t + (travelTime ?? Math.max(0.1, distance / 0.42))
    add(moveMachineTool(frame, point, yaw, layout, t), t)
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
    if (step === 'start') {
      add(frame, t)
      const [x, , z] = frame.tip
      move([x, START_BUTTON[1] - PAD_BOTTOM, z], frame.yaw, 0.36)
      move([x, pushHeight(1), z], frame.yaw, 0.42)
      add(frame, frame.t + 0.18)
      move([x, START_BUTTON[1] - PAD_BOTTOM, z], frame.yaw, 0.22)
      move([x, pushHeight(0) + 0.035, z], frame.yaw)
      continue
    }
    add(contactMachine(frame, layout, t), t)
    if (frame.machine!.onHandle) move(handlePosition(Number(step !== 'close')), 0)
  }
  for (const point of approach(HOME, frame.tip)) move(point, 0)
  return { id: 'machine-cycle', name: 'Reference cycle', sample: true, layout, frames }
}

export const MACHINE_SAMPLE = referenceCycle()
