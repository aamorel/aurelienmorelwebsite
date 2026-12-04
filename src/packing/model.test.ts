import { describe, expect, it } from 'vitest'
import {
  alignedGrasp,
  atTime,
  duration,
  grasp,
  INITIAL,
  moveTool,
  PICK,
  rotate,
  SAMPLES,
  startFrame,
  toggleGrip,
} from './model'

describe('packing recordings', () => {
  it('closes on the part, carries it with the jaws and releases into the bin', () => {
    for (const take of SAMPLES) {
      const touch = grasp(take)!
      expect(touch.holding).toBe(true)
      expect(atTime(take.frames, touch.t - 0.01).holding).toBe(false)
      expect(atTime(take.frames, touch.t).holding).toBe(true)
      expect(atTime(take.frames, 3.2).part[1]).toBeGreaterThan(PICK + 0.15)
      const end = atTime(take.frames, duration(take))
      expect(end.packed).toBe(true)
      expect(end.holding).toBe(false)
    }
  })
  it('removes the original part translation and yaw while preserving the offset', () => {
    const a = grasp(SAMPLES[0])!,
      b = grasp(SAMPLES[1])!
    expect(alignedGrasp(a)).toEqual({ x: 0, y: 0, z: 0, yaw: 0 })
    expect(alignedGrasp(b).x).toBeCloseTo(0.015)
    expect(alignedGrasp(b).z).toBeCloseTo(0.018)
    expect(alignedGrasp(b).yaw).toBeCloseTo(0.17)
    const f = moveTool(b, [-0.17, 1.08, 0.12], b.yaw + Math.PI / 2)
    expect(alignedGrasp(f).x).toBeCloseTo(0.015)
    expect(alignedGrasp(f).z).toBeCloseTo(0.018)
  })
  it('allows an empty close and a second attempt after a miss', () => {
    const missed = toggleGrip(startFrame(INITIAL), INITIAL.bin)
    expect(missed.closed).toBe(true)
    expect(missed.holding).toBe(false)
    const opened = toggleGrip(missed, INITIAL.bin)
    const reached = moveTool(opened, opened.part)
    expect(toggleGrip(reached, INITIAL.bin).holding).toBe(true)
    expect(toggleGrip({ ...reached, yaw: Math.PI / 2 }, INITIAL.bin).holding).toBe(false)
    expect(rotate([0.01, 0], Math.PI / 2)[1]).toBeCloseTo(-0.01)
  })
})
