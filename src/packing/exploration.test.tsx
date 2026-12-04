import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { PACKING_PARTS } from './catalog'
import { armAngles, solveArm } from './kinematics'
import { HIGH, INITIAL, SAMPLES, TABLE, moveTool, startFrame, toggleGrip } from './model'

vi.mock('./Cell', () => ({ default: () => null }))
const slot = 'packing-cell.takes.v1'
afterEach(() => {
  cleanup()
  localStorage.clear()
})
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('packing take exploration', () => {
  it('deletes a previously saved take, preserves other tabs’ takes and repairs the comparison pair', async () => {
    const old = { ...SAMPLES[0], sample: false, id: 'old', name: 'Take 07' }
    const other = { ...SAMPLES[1], sample: false, id: 'other', name: 'Take 08' }
    localStorage.setItem(slot, JSON.stringify([old]))
    render(<App />)
    await screen.findByRole('button', { name: 'Delete Take 07' })
    click(/^Take 07/)
    click('Grasp comparison')
    fireEvent.change(screen.getByRole('combobox', { name: 'Grasp A' }), {
      target: { value: 'old' },
    })
    click('Workcell')
    localStorage.setItem(slot, JSON.stringify([other, old]))
    click('Delete Take 07')
    expect(JSON.parse(localStorage.getItem(slot)!).map((t: { id: string }) => t.id)).toEqual([
      'other',
    ])
    click('Grasp comparison')
    const pair = screen.getAllByRole('combobox') as HTMLSelectElement[]
    expect(pair[0].value).not.toBe('old')
    expect(pair[0].value).not.toBe(pair[1].value)
    click('Workcell')
    click('Undo')
    expect(screen.getByRole('button', { name: 'Delete Take 07' })).toBeTruthy()
    cleanup()
    render(<App />)
    expect(await screen.findByRole('button', { name: 'Delete Take 07' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete Reference grasp' })).toBeNull()
  })
  it('keeps camera, recorded pose and angle traces on one playhead', async () => {
    render(<App />)
    click('Inspect take')
    click('Jump to grasp')
    click('Torso camera')
    const panel = screen.getByRole('region', { name: 'Trajectory inspector' })
    expect(within(panel).getByText('Held')).toBeTruthy()
    expect(within(panel).getByText('-250 / 847 / 90')).toBeTruthy()
    const before = within(panel).getByRole('button', { name: /Elbow flexion/ }).textContent
    click('Wrist camera')
    expect(within(panel).getByRole('button', { name: /Elbow flexion/ }).textContent).toBe(before)
    fireEvent.change(within(panel).getByRole('slider'), { target: { value: '6.4' } })
    expect(within(panel).getByText('Packed')).toBeTruthy()
    expect(
      (screen.getByRole('slider', { name: 'Replay position' }) as HTMLInputElement).value,
    ).toBe('6.4')
    expect(within(panel).getByRole('button', { name: /Elbow flexion/ }).textContent).not.toBe(
      before,
    )
    click(/Shoulder lift/)
    expect(within(panel).getByRole('img', { name: 'Shoulder lift over time' })).toBeTruthy()
  })
  it('derives elbow flexion from the same links used to render the arm', () => {
    for (const f of SAMPLES[0].frames) {
      const { shoulder, wrist } = solveArm(f.tip, -1)
      const reach = shoulder.distanceTo(wrist)
      const expected =
        (Math.acos((reach ** 2 - 0.38 ** 2 - 0.44 ** 2) / (2 * 0.38 * 0.44)) * 180) / Math.PI
      expect(armAngles(f).elbow).toBeCloseTo(expected, 6)
    }
  })
  it.each(PACKING_PARTS)('picks and releases $name at its own surface height', (part) => {
    const f = startFrame({ ...INITIAL, partId: part.id })
    expect(f.part[1]).toBeCloseTo(TABLE + part.restHeight)
    const grasped = toggleGrip(moveTool(f, f.part, 0, part.id), INITIAL.bin, part.id)
    expect(grasped.holding).toBe(true)
    const carried = moveTool(grasped, [INITIAL.bin[0], HIGH, INITIAL.bin[1]], 0, part.id)
    const packed = toggleGrip(carried, INITIAL.bin, part.id)
    expect(packed.packed).toBe(true)
    expect(packed.part[1]).toBeCloseTo(TABLE + part.restHeight + 0.012)
  })
})
