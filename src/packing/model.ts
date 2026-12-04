import { getPart } from './catalog'
export type Point = [number, number, number]
export type Planar = [number, number]
export type Scene = 'packing' | 'machine'
export type Layout = { scene?: Scene; partId?: string; part: Planar; angle: number; bin: Planar }
export const machineSteps = [
  'open',
  'pick',
  'load',
  'close',
  'start',
  'running',
  'reopen',
  'retrieve',
  'unload',
  'done',
] as const
export type MachineStep = (typeof machineSteps)[number]
export type MachineState = {
  step: MachineStep
  door: number
  onHandle: boolean
  startedAt: number | null
  buttonDepth?: number
}
export type Frame = {
  t: number
  tip: Point
  yaw: number
  closed: boolean
  part: Point
  partYaw: number
  holding: boolean
  packed: boolean
  machine?: MachineState
}
export type Take = { id: string; name: string; layout: Layout; frames: Frame[]; sample?: boolean }
export const TABLE = 0.82
export const PICK = TABLE + 0.027
export const HIGH = 1.12
export const HOME: Point = [-0.2, 1.06, -0.07]
export const INITIAL: Layout = { part: [-0.25, 0.09], angle: 0, bin: [0.19, 0.035] }
export const bound = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const mix = (a: number, b: number, u: number) => a + (b - a) * u
const mixPoint = (a: Point, b: Point, u: number): Point => [
  mix(a[0], b[0], u),
  mix(a[1], b[1], u),
  mix(a[2], b[2], u),
]
export const turn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const mixAngle = (a: number, b: number, u: number) => a + turn(b - a) * u
export const degrees = (angle: number) => Math.round((turn(angle) * 180) / Math.PI)

export function rotate([x, z]: Planar, angle: number): Planar {
  return [Math.cos(angle) * x + Math.sin(angle) * z, -Math.sin(angle) * x + Math.cos(angle) * z]
}

export function startFrame(layout: Layout): Frame {
  return {
    t: 0,
    tip: [...HOME],
    yaw: 0,
    closed: false,
    holding: false,
    packed: false,
    part: [layout.part[0], TABLE + getPart(layout.partId).restHeight, layout.part[1]],
    partYaw: layout.angle,
    ...(layout.scene === 'machine' && {
      machine: {
        step: 'open',
        door: 0,
        onHandle: false,
        startedAt: null,
        buttonDepth: 0,
      } as MachineState,
    }),
  }
}

export function moveTool(frame: Frame, position: Point, yaw = frame.yaw, partId?: string): Frame {
  const x = bound(position[0], -0.45, 0.31)
  const z = bound(position[2], -0.13, 0.24)
  const tip: Point = [x, bound(position[1], TABLE + getPart(partId).restHeight, HIGH), z]
  if (!frame.holding) return { ...frame, tip, yaw }
  const [dx, dz] = rotate(
    [frame.part[0] - frame.tip[0], frame.part[2] - frame.tip[2]],
    yaw - frame.yaw,
  )
  return {
    ...frame,
    tip,
    yaw,
    part: [x + dx, tip[1] + frame.part[1] - frame.tip[1], z + dz],
    partYaw: frame.partYaw + yaw - frame.yaw,
  }
}

export function toggleGrip(frame: Frame, bin: Planar, partId?: string): Frame {
  const part = getPart(partId)
  if (frame.closed) {
    if (!frame.holding) return { ...frame, closed: false }
    const packed =
      Math.abs(frame.part[0] - bin[0]) <= 0.095 && Math.abs(frame.part[2] - bin[1]) <= 0.067
    return {
      ...frame,
      closed: false,
      holding: false,
      packed,
      part: [frame.part[0], TABLE + part.restHeight + (packed ? 0.012 : 0), frame.part[2]],
    }
  }
  const [dx, dz] = rotate(
    [frame.tip[0] - frame.part[0], frame.tip[2] - frame.part[2]],
    -frame.partYaw,
  )
  const holding =
    Math.abs(dx) <= 0.044 - part.gripHalfWidth &&
    Math.abs(dz) <= part.gripHalfLength &&
    Math.abs(frame.tip[1] - frame.part[1]) < 0.032 &&
    Math.abs(Math.sin(frame.yaw - frame.partYaw)) < 0.72
  return { ...frame, closed: true, holding, packed: holding ? false : frame.packed }
}

export function atTime(frames: Frame[], t: number): Frame {
  let lo = 0
  let hi = frames.length - 1
  if (t <= frames[0].t) return frames[0]
  if (t >= frames[hi].t) return frames[hi]
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1
    if (frames[mid].t <= t) lo = mid
    else hi = mid
  }
  const a = frames[lo],
    b = frames[hi]
  const u = (t - a.t) / (b.t - a.t)
  return {
    ...a,
    t,
    tip: mixPoint(a.tip, b.tip, u),
    yaw: mixAngle(a.yaw, b.yaw, u),
    part: a.holding === b.holding ? mixPoint(a.part, b.part, u) : a.part,
    partYaw: mixAngle(a.partYaw, b.partYaw, u),
    ...(a.machine &&
      b.machine && {
        machine: {
          ...a.machine,
          door: mix(a.machine.door, b.machine.door, u),
          ...(a.machine.buttonDepth !== undefined &&
            b.machine.buttonDepth !== undefined && {
              buttonDepth: mix(a.machine.buttonDepth, b.machine.buttonDepth, u),
            }),
        },
      }),
  }
}

export const grasp = (take: Take) => take.frames.find((f) => f.holding)
export const duration = (take: Take) => take.frames[take.frames.length - 1].t

export function alignedGrasp(frame: Frame) {
  const [x, z] = rotate(
    [frame.tip[0] - frame.part[0], frame.tip[2] - frame.part[2]],
    -frame.partYaw,
  )
  return { x, z, y: frame.tip[1] - frame.part[1], yaw: turn(frame.yaw - frame.partYaw) }
}

function example(id: string, name: string, layout: Layout, offset: Planar, twist: number): Take {
  const [dx, dz] = rotate(offset, layout.angle)
  const x = layout.part[0] + dx,
    z = layout.part[1] + dz
  const yaw = layout.angle + twist
  let f = startFrame(layout)
  const frames: Frame[] = [f]
  const add = (t: number, next: Frame) => {
    f = { ...next, t }
    frames.push(f)
  }
  add(0.9, moveTool(f, [x, 1.025, z], yaw))
  add(1.65, moveTool(f, [x, PICK, z], yaw))
  add(1.9, toggleGrip(f, layout.bin))
  add(2.65, moveTool(f, [x, 1.04, z]))
  add(3.95, moveTool(f, [layout.bin[0] + dx, 1.04, layout.bin[1] + dz], yaw))
  add(4.65, moveTool(f, [layout.bin[0] + dx, 0.94, layout.bin[1] + dz]))
  add(4.85, toggleGrip(f, layout.bin))
  add(5.45, moveTool(f, [layout.bin[0], 1.07, layout.bin[1]]))
  add(6.4, moveTool(f, HOME, 0))
  return { id, name, layout, frames, sample: true }
}

export const SAMPLES: Take[] = [
  example('reference', 'Reference grasp', INITIAL, [0, 0], 0),
  example(
    'offset',
    'Offset grasp',
    { ...INITIAL, part: [-0.33, 0.16], angle: Math.PI / 6 },
    [0.015, 0.018],
    0.17,
  ),
]

export function shiftedLayout(
  layout: Layout,
  object: 'part' | 'bin',
  x: number,
  z: number,
): Layout {
  if (layout.scene === 'machine') {
    const position: Planar =
      object === 'part'
        ? [bound(x, -0.41, -0.31), bound(z, -0.075, 0.18)]
        : [bound(x, -0.17, -0.105), bound(z, -0.055, 0.15)]
    return { ...layout, [object]: position }
  }
  const position: Planar =
    object === 'part'
      ? [bound(x, -0.41, -0.135), bound(z, -0.075, 0.19)]
      : [bound(x, 0.105, 0.245), bound(z, -0.055, 0.13)]
  return { ...layout, [object]: position }
}
