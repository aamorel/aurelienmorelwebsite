import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { atTime, duration, shiftedLayout, startFrame, type Take } from './model'
import {
  contactMachine,
  handlePosition,
  MACHINE_LAYOUT,
  MACHINE_SAMPLE,
  machineCommand,
  machineStep,
  moveMachineTool,
  START_BUTTON,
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

it('records and reloads a complete cycle in its edited scene with independently seekable phases', () => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const select = (value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name: 'Workcell scene' }), {
      target: { value },
    })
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
  expect(
    (screen.getByRole('combobox', { name: 'Workcell scene' }) as HTMLSelectElement).disabled,
  ).toBe(true)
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
  reach('Reach start button')
  click('Press Start')
  advance(4800)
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
