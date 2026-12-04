import { memo, useMemo } from 'react'
import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Point = [number, number, number]
type Ring = [height: number, xRadius: number, zRadius: number, zOffset?: number]

const alloy = new MeshStandardMaterial({ color: '#b7c3ca', metalness: 0.53, roughness: 0.36 })
const pearl = new MeshStandardMaterial({ color: '#e0e7e9', metalness: 0.4, roughness: 0.32 })
const titanium = new MeshStandardMaterial({ color: '#697985', metalness: 0.56, roughness: 0.4 })
const joint = new MeshStandardMaterial({ color: '#283039', metalness: 0.42, roughness: 0.41 })
const rubber = new MeshStandardMaterial({ color: '#171e24', metalness: 0.04, roughness: 0.83 })
const glass = new MeshStandardMaterial({ color: '#102129', metalness: 0.3, roughness: 0.15 })
const optic = new MeshStandardMaterial({ color: '#7198ab', metalness: 0.55, roughness: 0.2 })
const indicator = new MeshStandardMaterial({
  color: '#a8ebee',
  emissive: '#56cdd4',
  emissiveIntensity: 0.4,
})

const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.1)
const ball = new SphereGeometry(1, 24, 16)
const drum = new CylinderGeometry(1, 1, 1, 32)
const alongX: Point = [0, 0, Math.PI / 2]
const alongZ: Point = [Math.PI / 2, 0, 0]
const up = new Vector3(0, 1, 0)

// Each ring defines the section of a housing. A partial sweep gives the visor
// the same curvature as the helmet, including its recessed chin and temples.
function housing(rings: Ring[], extent = Math.PI, roundness = 0.83) {
  const positions: number[] = []
  const indices: number[] = []
  const sections = 48
  for (const [height, xRadius, zRadius, zOffset = 0] of rings) {
    for (let section = 0; section <= sections; section++) {
      const angle = -extent + (2 * extent * section) / sections
      const x = Math.sin(angle),
        z = Math.cos(angle)
      positions.push(
        xRadius * Math.sign(x) * Math.pow(Math.abs(x), roundness),
        height,
        zOffset + zRadius * Math.sign(z) * Math.pow(Math.abs(z), roundness),
      )
    }
  }
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let section = 0; section < sections; section++) {
      const a = ring * (sections + 1) + section
      const b = a + sections + 1
      indices.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const chest = housing([
  [-0.195, 0.002, 0.002],
  [-0.185, 0.083, 0.072, -0.003],
  [-0.149, 0.107, 0.086],
  [-0.077, 0.145, 0.1, 0.004],
  [0.011, 0.175, 0.109, 0.001],
  [0.067, 0.166, 0.106, -0.003],
  [0.101, 0.128, 0.09, -0.004],
  [0.116, 0.082, 0.064],
  [0.118, 0.002, 0.002],
])
const helmet = housing([
  [-0.115, 0.001, 0.001],
  [-0.106, 0.043, 0.056, 0.006],
  [-0.085, 0.07, 0.085, 0.002],
  [-0.04, 0.088, 0.097, 0.001],
  [0.025, 0.098, 0.102],
  [0.076, 0.088, 0.091, -0.003],
  [0.102, 0.069, 0.072, -0.004],
  [0.118, 0.039, 0.043, -0.005],
  [0.122, 0.001, 0.001, -0.005],
])
const visor = housing(
  [
    [-0.084, 0.07, 0.086, 0.003],
    [-0.067, 0.083, 0.094, 0.004],
    [-0.035, 0.093, 0.102, 0.003],
    [0.024, 0.103, 0.107, 0.001],
    [0.053, 0.1, 0.106, -0.001],
    [0.065, 0.096, 0.102, -0.001],
  ],
  1.33,
)
const forearmShell = housing([
  [0.04, 0.001, 0.001],
  [0.05, 0.039, 0.041],
  [0.14, 0.061, 0.055],
  [0.3, 0.062, 0.057],
  [0.64, 0.049, 0.048],
  [0.86, 0.038, 0.041],
  [0.93, 0.034, 0.036],
  [0.935, 0.001, 0.001],
])
const upperShell = housing([
  [0.1, 0.001, 0.001],
  [0.105, 0.049, 0.051],
  [0.18, 0.062, 0.061],
  [0.32, 0.066, 0.064],
  [0.64, 0.055, 0.051],
  [0.81, 0.045, 0.044],
  [0.87, 0.039, 0.039],
  [0.875, 0.001, 0.001],
])

type PieceProps = {
  geometry?: BufferGeometry
  material?: MeshStandardMaterial
  position?: Point
  scale?: Point
  rotation?: Point
}
function Piece({ geometry = box, material = alloy, ...transform }: PieceProps) {
  return <mesh geometry={geometry} material={material} {...transform} castShadow receiveShadow />
}

const Body = memo(function Body() {
  return (
    <group position={[0, 0, -0.38]}>
      <Piece position={[0, 0.137, -0.026]} scale={[0.48, 0.125, 0.43]} material={joint} />
      <Piece position={[0, 0.189, -0.025]} scale={[0.47, 0.104, 0.42]} material={alloy} />
      <Piece position={[0, 0.226, -0.036]} scale={[0.38, 0.073, 0.33]} material={pearl} />
      {[-1, 1].map((side) =>
        [-1, 1].map((end) => (
          <group key={side + ':' + end} position={[side * 0.21, 0.083, end * 0.145 - 0.028]}>
            <Piece
              geometry={drum}
              material={rubber}
              rotation={alongX}
              scale={[0.082, 0.07, 0.082]}
            />
            <Piece
              geometry={drum}
              material={titanium}
              rotation={alongX}
              position={[side * 0.036, 0, 0]}
              scale={[0.041, 0.006, 0.041]}
            />
          </group>
        )),
      )}
      <Piece position={[0, 0.54, -0.055]} scale={[0.134, 0.61, 0.145]} material={titanium} />
      <Piece position={[0, 0.52, -0.063]} scale={[0.115, 0.55, 0.157]} material={joint} />
      <Piece position={[0, 0.776, -0.049]} scale={[0.167, 0.115, 0.185]} material={pearl} />
      <Piece position={[0, 0.86, -0.02]} scale={[0.23, 0.145, 0.172]} material={alloy} />
      <Piece
        geometry={ball}
        position={[0, 0.982, 0]}
        scale={[0.102, 0.105, 0.086]}
        material={joint}
      />
      {[-0.043, -0.016, 0.012, 0.039].map((offset) => (
        <Piece
          key={offset}
          geometry={drum}
          material={rubber}
          position={[0, 0.984 + offset, 0]}
          scale={[0.103, 0.016, 0.085]}
        />
      ))}
      <Piece geometry={chest} position={[0, 1.209, 0]} material={pearl} />
      <Piece position={[0, 1.256, 0.106]} scale={[0.126, 0.033, 0.016]} material={joint} />
      {[-0.048, 0.035, 0.049].map((x, i) => (
        <Piece
          key={x}
          geometry={drum}
          rotation={alongZ}
          position={[x, 1.256, 0.116]}
          scale={i === 0 ? [0.01, 0.006, 0.01] : [0.006, 0.006, 0.006]}
          material={optic}
        />
      ))}
      <Piece position={[0, 1.182, 0.106]} scale={[0.033, 0.004, 0.004]} material={titanium} />
      <Piece
        geometry={drum}
        position={[0, 1.35, -0.002]}
        scale={[0.059, 0.08, 0.053]}
        material={joint}
      />
      <group position={[0, 1.471, 0.004]} rotation={[0.06, 0, 0]}>
        <Piece geometry={helmet} material={alloy} />
        <Piece geometry={visor} material={glass} />
        <Piece position={[0, 0.012, 0.108]} scale={[0.078, 0.019, 0.006]} material={joint} />
        {[-1, 1].map((side) => (
          <group key={side}>
            <Piece
              geometry={drum}
              rotation={alongZ}
              position={[side * 0.026, 0.012, 0.112]}
              scale={[0.007, 0.003, 0.007]}
              material={optic}
            />
            <Piece
              geometry={drum}
              position={[side * 0.092, -0.005, -0.01]}
              rotation={alongX}
              scale={[0.031, 0.011, 0.031]}
              material={titanium}
            />
          </group>
        ))}
      </group>
    </group>
  )
})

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

function ArmLink({ start, end, lower }: { start: Vector3; end: Vector3; lower?: boolean }) {
  const delta = end.clone().sub(start)
  const length = delta.length()
  const quaternion = new Quaternion().setFromUnitVectors(up, delta.normalize())
  return (
    <group position={start} quaternion={quaternion} scale={[1, length, 1]}>
      <Piece
        geometry={drum}
        material={joint}
        position={[0, 0.49, 0]}
        scale={[0.032, 0.96, 0.032]}
      />
      <Piece geometry={lower ? forearmShell : upperShell} material={lower ? alloy : pearl} />
    </group>
  )
}

function Gripper({ tip, yaw, closed }: PackingRobotProps) {
  const separation = closed ? 0.026 : 0.056
  return (
    <group position={tip} rotation={[0, yaw, 0]}>
      <Piece
        geometry={drum}
        position={[0, 0.124, 0]}
        scale={[0.038, 0.037, 0.038]}
        material={titanium}
      />
      <Piece position={[0, 0.087, 0]} scale={[0.114, 0.052, 0.06]} material={joint} />
      <Piece position={[0, 0.087, 0.03]} scale={[0.076, 0.033, 0.008]} material={titanium} />
      <Piece
        position={[0, 0.101, 0.058]}
        rotation={[0.64, 0, 0]}
        scale={[0.039, 0.032, 0.023]}
        material={rubber}
      />
      <Piece
        geometry={ball}
        position={[0, 0.092, 0.069]}
        scale={[0.007, 0.005, 0.007]}
        material={optic}
      />
      <Piece position={[0.029, 0.09, 0.035]} scale={[0.009, 0.004, 0.003]} material={indicator} />
      {[-1, 1].map((side) => (
        <group key={side} position={[side * separation, 0, 0]}>
          <Piece position={[0, 0.037, 0]} scale={[0.014, 0.059, 0.027]} material={titanium} />
          <Piece
            position={[-side * 0.004, 0.009, 0]}
            scale={[0.017, 0.037, 0.025]}
            material={rubber}
          />
        </group>
      ))}
    </group>
  )
}

type PackingRobotProps = { tip: Point; yaw: number; closed: boolean }
const restingTip: Point = [0.26, 0.93, -0.19]

const Arm = memo(function Arm({ tip, yaw, closed, side }: PackingRobotProps & { side: number }) {
  const [x, y, z] = tip
  const shoulder = side < 0 ? shoulders.right : shoulders.left
  const wrist = useMemo(() => new Vector3(x, y + 0.13, z), [x, y, z])
  const elbow = useMemo(() => elbowPosition(shoulder, wrist, side), [shoulder, wrist, side])
  return (
    <group>
      <group position={shoulder}>
        <Piece geometry={ball} scale={[0.081, 0.082, 0.077]} material={joint} />
        <Piece
          geometry={ball}
          position={[side * 0.035, 0.014, 0]}
          scale={[0.064, 0.077, 0.073]}
          material={alloy}
        />
        <Piece
          geometry={drum}
          rotation={alongX}
          position={[side * 0.094, 0.012, 0]}
          scale={[0.03, 0.01, 0.03]}
          material={titanium}
        />
      </group>
      <ArmLink start={shoulder} end={elbow} />
      <group position={elbow}>
        <Piece geometry={ball} scale={[0.053, 0.053, 0.052]} material={joint} />
        <Piece
          geometry={drum}
          rotation={alongX}
          position={[side * 0.041, 0, 0]}
          scale={[0.036, 0.022, 0.036]}
          material={titanium}
        />
        <Piece
          geometry={drum}
          rotation={alongX}
          position={[side * 0.053, 0, 0]}
          scale={[0.018, 0.005, 0.018]}
          material={joint}
        />
      </group>
      <ArmLink start={elbow} end={wrist} lower />
      <Piece
        position={wrist.toArray()}
        geometry={ball}
        scale={[0.037, 0.037, 0.037]}
        material={joint}
      />
      <Gripper tip={tip} yaw={yaw} closed={closed} />
    </group>
  )
})

/** Original G1-style mobile manipulator, with a downward-facing parallel-jaw tool. */
export function PackingRobot(props: PackingRobotProps) {
  return (
    <group dispose={null}>
      <Body />
      <Arm side={1} tip={restingTip} yaw={-0.18} closed />
      <Arm side={-1} {...props} />
    </group>
  )
}
