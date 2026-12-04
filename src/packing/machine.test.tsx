import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import {
  atTime,
  duration,
  shiftedLayout,
  startFrame,
  type Frame,
  type Take,
  type Point,
} from './model'
import { padOffset, PAD_BOTTOM } from './gripper'
import {
  contactMachine,
  handlePosition,
  MACHINE_LAYOUT,
  MACHINE_SAMPLE,
  machineCommand,
  machineStep,
  moveMachineTool,
  START_BUTTON,
  BUTTON_TRAVEL,
  pushHeight,
} from './machine'

vi.mock('./Cell', () => ({ default: () => null }))
const slot = 'packing-cell.takes.v1'
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  localStorage.clear()
})

it('requires contact with the handle, follows its rail, and keeps the door locked for exactly five seconds', () => {
  const layout = MACHINE_LAYOUT
  const initial = startFrame(layout)
  const away = moveMachineTool(initial, START_BUTTON, 0, layout)
  expect(contactMachine(away, layout, 1)).toBe(away)
  const grip = contactMachine(moveMachineTool(initial, handlePosition(0), 0, layout), layout, 2)
  const half = handlePosition(0.5)
  const sliding = moveMachineTool(grip, [half[0], 1.12, -0.13], 1.5, layout)
  expect(sliding.tip).toEqual(half)
  expect(sliding.machine?.onHandle).toBe(true)
  expect(sliding.machine?.door).toBeCloseTo(0.5)
  expect(moveMachineTool(sliding, handlePosition(1), 0, layout).machine?.step).toBe('pick')
  const run = MACHINE_SAMPLE.frames.find((f) => f.machine?.step === 'running')!
  const start = run.machine!.startedAt!
  const waiting = moveMachineTool(run, handlePosition(0), 0, layout)
  expect(machineCommand(waiting, layout, start + 4.999)).toBeNull()
  expect(contactMachine(waiting, layout, start + 4.999)).toBe(waiting)
  expect(contactMachine(waiting, layout, start + 5).machine).toMatchObject({
    step: 'reopen',
    onHandle: true,
  })
  const recording = MACHINE_SAMPLE.frames
  expect(machineStep(atTime(recording, start + 1), start + 1)).toBe('running')
  expect(machineStep(atTime(recording, start + 5), start + 5)).toBe('reopen')
  expect(atTime(recording, duration(MACHINE_SAMPLE)).machine?.step).toBe('done')
})

it('requires a downward fingertip stroke on the cap and records partial presses', () => {
  const ready = MACHINE_SAMPLE.frames.find((f) => f.machine?.step === 'start')!
  const move = (f: Frame, p: Point, yaw = f.yaw) => moveMachineTool(f, p, yaw, MACHINE_LAYOUT, 9)
  const [x, , z] = START_BUTTON
  for (const [side, yaw] of [
    [1, 0],
    [-1, Math.PI / 2],
  ]) {
    const [dx, , dz] = padOffset(side, yaw, false)
    const over: Point = [x - dx, pushHeight(0), z - dz]
    const aligned = move(ready, over, yaw)
    expect(contactMachine(aligned, MACHINE_LAYOUT, 9)).toBe(aligned)
    const halfway = move(aligned, [
      over[0],
      START_BUTTON[1] - PAD_BOTTOM - BUTTON_TRAVEL / 2,
      over[2],
    ])
    expect(halfway.machine?.step).toBe('start')
    expect(halfway.machine?.buttonDepth).toBeCloseTo(BUTTON_TRAVEL / 2)
    const interpolated = atTime(
      [
        { ...aligned, t: 1 },
        { ...halfway, t: 2 },
      ],
      1.5,
    )
    expect(interpolated.machine?.buttonDepth).toBeCloseTo(BUTTON_TRAVEL / 4)
    expect(move(halfway, over).machine?.buttonDepth).toBe(0)
    const pressed = move(halfway, [over[0], pushHeight(1), over[2]])
    expect(pressed.machine).toMatchObject({
      step: 'running',
      startedAt: 9,
      buttonDepth: BUTTON_TRAVEL,
    })
    // A lateral entry below the button and a descent centered in the jaw gap both miss.
    const away = move(ready, [x, pushHeight(0), z])
    const betweenJaws = move(away, [x, pushHeight(1), z])
    expect(betweenJaws.machine?.step).toBe('start')
    expect(move(betweenJaws, [over[0], pushHeight(1), over[2]], yaw).machine?.step).toBe('start')
  }
})

it('records and reloads a complete cycle in its edited scene with independently seekable phases', () => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const select = (value: string) => click(value === 'packing' ? 'Packing cell' : 'Machine tending')
  const cycle = () => within(screen.getByRole('region', { name: 'Machine cycle' }))
  function reach(name: string) {
    click(name)
    advance(2200)
  }
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Packing cell' })).toBeTruthy()
  select('machine')
  click('Threaded pipe elbow')
  click('Rotate part')
  select('packing')
  expect(screen.queryByRole('region', { name: 'Machine cycle' })).toBeNull()
  select('machine')
  expect(screen.getByText('Ready to record in this layout.')).toBeTruthy()
  click('Record demo')
  expect((screen.getByRole('button', { name: 'Packing cell' }) as HTMLButtonElement).disabled).toBe(
    true,
  )
  reach('Reach door handle')
  click('Grip handle')
  reach('Slide door open')
  reach('Reach part')
  click('Grasp part')
  reach('Reach chamber')
  click('Release in chamber')
  reach('Reach door handle')
  click('Grip handle')
  reach('Slide door closed')
  reach('Align fingertip')
  const push = cycle().getByRole('slider', { name: 'Fingertip push' })
  fireEvent.change(push, { target: { value: '80' } })
  advance(1000)
  expect(cycle().getByText('Drag down on START, or slide to push.')).toBeTruthy()
  fireEvent.change(push, { target: { value: '100' } })
  advance(5000)
  expect(cycle().getByText('Machine running')).toBeTruthy()
  expect(cycle().queryByRole('button')).toBeNull()
  advance(250)
  reach('Reach door handle')
  click('Grip handle')
  reach('Slide door open')
  reach('Reach part')
  click('Grasp part')
  reach('Reach output tray')
  click('Release on tray')
  expect(cycle().getByText('Cycle complete')).toBeTruthy()
  click('Finish recording')
  const [saved] = JSON.parse(localStorage.getItem(slot)!) as Take[]
  expect(saved.layout).toMatchObject({ scene: 'machine', partId: 'pipe-elbow', angle: Math.PI / 6 })
  expect(saved.frames[saved.frames.length - 1].machine?.step).toBe('done')
  const start = saved.frames.find((f) => f.machine?.step === 'running')!.t
  click('Jump to Start press')
  expect(screen.getByText('START travel · 12 mm')).toBeTruthy()
  expect(cycle().getByText('5.0 s')).toBeTruthy()
  fireEvent.change(screen.getByRole('slider', { name: 'Replay position' }), {
    target: { value: start + 2.5 },
  })
  expect(cycle().getByText('2.5 s')).toBeTruthy()
  click('Wrist camera')
  click('Jump to unload')
  expect(cycle().getByText('Open the machine door')).toBeTruthy()
  expect(
    Number((screen.getByRole('slider', { name: 'Replay position' }) as HTMLInputElement).value),
  ).toBeCloseTo(start + 5, 2)
  click('Jump to load')
  expect(cycle().getByText('Open the machine door')).toBeTruthy()
  cleanup()
  render(<App />)
  expect(screen.queryByRole('button', { name: 'Delete Take 01' })).toBeNull()
  select('machine')
  expect(screen.getByRole('button', { name: 'Delete Take 01' })).toBeTruthy()
})

it('keeps edited machine layouts clear of the chamber and preserves packing recordings without scene metadata', () => {
  expect(shiftedLayout(MACHINE_LAYOUT, 'bin', 0.3, 0.23).bin[0]).toBeLessThan(0)
  const packed = startFrame({ part: [-0.3, 0.05], angle: 0, bin: [0.2, 0.03] })
  expect(packed.machine).toBeUndefined()
})
