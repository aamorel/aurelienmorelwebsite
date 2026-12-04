import { rotate, type Point } from './model'

// Both the rendered rubber pads and the contact model use these tool-local dimensions.
export const PAD_INSET = 0.004
export const PAD_CENTER_Y = 0.009
export const PAD_SIZE: Point = [0.017, 0.037, 0.025]
export const PAD_BOTTOM = PAD_CENTER_Y - PAD_SIZE[1] / 2

export function jawSpacing(closed: boolean, contactHalfWidth?: number) {
  if (!closed) return 0.056
  return contactHalfWidth === undefined ? 0.026 : contactHalfWidth + 0.0125
}

export function padOffset(side: number, yaw: number, closed: boolean): Point {
  const [x, z] = rotate([side * (jawSpacing(closed) - PAD_INSET), 0], yaw)
  return [x, PAD_BOTTOM, z]
}
