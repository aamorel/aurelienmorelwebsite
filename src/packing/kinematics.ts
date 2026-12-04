import { Vector3 } from 'three'
import { turn, type Frame, type Point } from './model'

const shoulders = {
  left: new Vector3(0.2, 1.3, -0.36),
  right: new Vector3(-0.2, 1.3, -0.36),
}

function elbowPosition(shoulder: Vector3, wrist: Vector3, side: number) {
  const reach = wrist.clone().sub(shoulder)
  const distance = Math.max(0.001, reach.length())
  reach.divideScalar(distance)
  const pole = side < 0 ? new Vector3(-1, -0.4, -0.22) : new Vector3(0.47, -0.95, -0.65)
  pole.addScaledVector(reach, -pole.dot(reach)).normalize()
  const upper = 0.38,
    lower = 0.44
  const along = Math.max(
    -upper,
    Math.min(upper, (upper * upper - lower * lower + distance * distance) / (2 * distance)),
  )
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
  return shoulder.clone().addScaledVector(reach, along).addScaledVector(pole, bend)
}

export function solveArm([x, y, z]: Point, side: number) {
  const shoulder = side < 0 ? shoulders.right : shoulders.left
  const wrist = new Vector3(x, y + 0.13, z)
  return { shoulder, elbow: elbowPosition(shoulder, wrist, side), wrist }
}

const down = new Vector3(0, -1, 0)
const toDegrees = 180 / Math.PI

// Link directions define the simulator's angles throughout both recording and replay.
export function armAngles(frame: Frame) {
  const { shoulder, elbow, wrist } = solveArm(frame.tip, -1)
  const upper = elbow.clone().sub(shoulder)
  const forearm = wrist.clone().sub(elbow)
  return {
    shoulder: upper.angleTo(down) * toDegrees,
    elbow: upper.angleTo(forearm) * toDegrees,
    wrist: forearm.angleTo(down) * toDegrees,
    yaw: turn(frame.yaw) * toDegrees,
  }
}
