import {
  Component,
  Suspense,
  memo,
  useMemo,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type PointerEvent,
} from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Line, useGLTF } from '@react-three/drei'
import {
  ExtrudeGeometry,
  Mesh,
  Path,
  PerspectiveCamera,
  Plane,
  PMREMGenerator,
  Raycaster,
  Shape,
  Vector2,
  Vector3,
} from 'three'
import CameraRig, { type CameraView } from './CameraRig'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { PackingRobot } from './PackingRobot'
import MachineStation from './MachineStation'
import Block from './StationBlock'
import {
  buttonPad,
  handlePosition,
  machineCommand,
  pushFraction,
  START_BUTTON,
  TRAY_HEIGHT,
} from './machine'
import { getPart } from './catalog'
import { TABLE, type Frame, type Layout } from './model'

type DragObject = 'part' | 'bin' | 'tool'
type Props = {
  frame: Frame
  time: number
  path?: Frame[]
  layout: Layout
  camera: CameraView
  recording: boolean
  navigate: boolean
  pan: boolean
  resetView: number
  editable: boolean
  onOperate: () => void
  onPush: (fraction: number) => void
  onMove: (object: DragObject, x: number, z: number) => void
}

const steel = '#9ca7b0',
  charcoal = '#273141',
  rail = '#657580',
  ultramarine = '#263dba'

const Bench = memo(function Bench() {
  return (
    <group>
      <Block at={[0.2, 0.784, 0.04]} size={[0.48, 0.072, 0.54]} color="#bdc6c6" metal={0.4} />
      <Block at={[-0.5, 0.775, 0.04]} size={[0.93, 0.061, 0.5]} color={charcoal} />
      {[-0.211, 0.291].map((z) => (
        <group key={z}>
          <Block at={[-0.496, 0.77, z]} size={[0.96, 0.085, 0.022]} color={steel} metal={0.64} />
          <Block at={[-0.496, 0.77, z + 0.001]} size={[0.96, 0.012, 0.024]} color={rail} />
        </group>
      ))}
      {Array.from({ length: 28 }, (_, i) => (
        <mesh
          key={i}
          position={[-0.949 + i * 0.033, 0.805, 0.04]}
          rotation={[Math.PI / 2, 0, 0]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.015, 0.015, 0.48, 16]} />
          <meshStandardMaterial
            color={i % 3 === 0 ? '#88969e' : '#a2afb4'}
            metalness={0.64}
            roughness={0.38}
          />
        </mesh>
      ))}
      {[-0.875, -0.096, 0.38].map((x) => (
        <group key={x}>
          {[-0.155, 0.235].map((z) => (
            <group key={z}>
              <Block at={[x, 0.395, z]} size={[0.045, 0.7, 0.045]} color={steel} metal={0.53} />
              <Block at={[x, 0.39, z + 0.023]} size={[0.007, 0.68, 0.002]} color={rail} />
              <Block at={[x, 0.031, z]} size={[0.076, 0.05, 0.076]} color={charcoal} />
            </group>
          ))}
          <Block at={[x, 0.247, 0.04]} size={[0.038, 0.044, 0.41]} color={steel} metal={0.5} />
        </group>
      ))}
      <Block at={[-0.25, 0.243, -0.155]} size={[1.28, 0.041, 0.038]} color={steel} metal={0.5} />
      <Block at={[-0.79, 0.655, 0.22]} size={[0.204, 0.136, 0.135]} color={charcoal} />
      <Block at={[-0.79, 0.66, 0.29]} size={[0.182, 0.11, 0.008]} color="#c9d0ce" />
      <Block at={[-0.807, 0.661, 0.3]} size={[0.058, 0.04, 0.009]} color="#23313c" />
      <mesh position={[-0.738, 0.663, 0.307]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.013, 0.013, 0.014, 20]} />
        <meshStandardMaterial color="#dc5227" />
      </mesh>
    </group>
  )
})

function makeBracket() {
  const shape = new Shape()
  shape.moveTo(-0.027, -0.066)
  shape.lineTo(0.027, -0.066)
  shape.lineTo(0.034, -0.055)
  shape.lineTo(0.034, -0.033)
  shape.lineTo(0.018, -0.025)
  shape.lineTo(0.018, 0.028)
  shape.lineTo(0.03, 0.035)
  shape.lineTo(0.03, 0.061)
  shape.lineTo(0.024, 0.068)
  shape.lineTo(-0.024, 0.068)
  shape.lineTo(-0.03, 0.061)
  shape.lineTo(-0.03, 0.035)
  shape.lineTo(-0.018, 0.028)
  shape.lineTo(-0.018, -0.025)
  shape.lineTo(-0.034, -0.033)
  shape.lineTo(-0.034, -0.055)
  shape.closePath()
  for (const z of [-0.047, 0.05]) {
    const hole = new Path()
    hole.absarc(0, z, 0.011, 0, Math.PI * 2, true)
    shape.holes.push(hole)
  }
  const geo = new ExtrudeGeometry(shape, {
    depth: 0.034,
    bevelSize: 0.0015,
    bevelThickness: 0.0015,
    bevelSegments: 2,
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, -0.024, 0)
  return geo
}
const bracket = makeBracket()

function CatalogMesh({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  const model = useMemo(() => {
    const clone = scene.clone(true)
    clone.traverse((node) => {
      if (node instanceof Mesh) {
        node.castShadow = true
        node.receiveShadow = true
      }
    })
    return clone
  }, [scene])
  return <primitive object={model} />
}

const ToolPath = memo(function ToolPath({ frames }: { frames: Frame[] }) {
  const points = useMemo(() => frames.map((f) => f.tip), [frames])
  return (
    <Line
      points={points}
      color="#242590"
      lineWidth={1.4}
      transparent
      opacity={0.67}
      depthWrite={false}
    />
  )
})

const Crate = memo(function Crate({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, TABLE, z]}>
      <Block at={[0, 0.007, 0]} size={[0.27, 0.014, 0.2]} color={ultramarine} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Block at={[0, 0.054, s * 0.1]} size={[0.28, 0.102, 0.009]} color={ultramarine} />
          <Block at={[0, 0.107, s * 0.1]} size={[0.291, 0.012, 0.017]} color="#4458c9" />
          <Block at={[s * 0.136, 0.054, 0]} size={[0.009, 0.102, 0.202]} color={ultramarine} />
          <Block at={[s * 0.138, 0.107, 0]} size={[0.017, 0.012, 0.214]} color="#4458c9" />
          {[-0.104, -0.061, 0, 0.061, 0.104].map((a) => (
            <Block key={a} at={[a, 0.05, s * 0.106]} size={[0.005, 0.09, 0.006]} color="#344ab6" />
          ))}
          <Block at={[0, 0.08, s * 0.107]} size={[0.068, 0.014, 0.003]} color="#182762" />
        </group>
      ))}
    </group>
  )
})

function Lighting() {
  const { gl, scene } = useThree()
  useLayoutEffect(() => {
    const room = new RoomEnvironment()
    const generator = new PMREMGenerator(gl)
    const result = generator.fromScene(room, 0.035)
    scene.environment = result.texture
    scene.environmentIntensity = 0.65
    room.dispose()
    generator.dispose()
    return () => {
      scene.environment = null
      result.dispose()
    }
  }, [gl, scene])
  return (
    <>
      <hemisphereLight args={['#f5f8ff', '#a2a3a2', 1.15]} />
      <directionalLight
        position={[-2.8, 4, 2.4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-normalBias={0.002}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2}
        shadow-camera-bottom={-2}
        shadow-camera-near={0.1}
        shadow-camera-far={10}
      />
    </>
  )
}

class SceneBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <p className="scene-error">
        The 3D view needs WebGL. Enable graphics acceleration to explore the cell. Grasp comparison
        is available below.
      </p>
    ) : (
      this.props.children
    )
  }
}

export default function Cell({
  frame,
  time,
  path,
  layout,
  camera,
  recording,
  editable,
  navigate,
  pan,
  resetView,
  onOperate,
  onPush,
  onMove,
}: Props) {
  const cameraRef = useRef<PerspectiveCamera | null>(null)
  const part = getPart(layout.partId)
  const pickup = TABLE + part.restHeight
  const command = recording && frame.machine ? machineCommand(frame, layout, time) : null
  const starting = frame.machine?.step === 'start'
  const pressingPad = starting || frame.machine?.buttonDepth ? buttonPad(frame) : null
  const target = command && starting ? START_BUTTON : command?.target
  const pressDrag = useRef<{ id: number; y: number; from: number } | null>(null)
  const drag = useRef<{
    id: number
    object: DragObject
    dx: number
    dz: number
    plane: number
  } | null>(null)
  const project = (e: PointerEvent<HTMLDivElement>, height: number) => {
    const rect = e.currentTarget.getBoundingClientRect(),
      cam = cameraRef.current
    if (!cam) return null
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      cam,
    )
    return ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3())
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current || pressDrag.current) {
      e.stopPropagation()
      return
    }
    if (
      e.button !== 0 ||
      !e.isPrimary ||
      e.shiftKey ||
      e.ctrlKey ||
      e.metaKey ||
      navigate ||
      camera !== 'cell' ||
      (!recording && !editable)
    )
      return
    if (target && !frame.machine?.onHandle) {
      const hit = project(e, target[1])
      if (hit && Math.hypot(hit.x - target[0], hit.z - target[2]) < 0.044) {
        e.stopPropagation()
        if (starting && command?.atContact) {
          pressDrag.current = { id: e.pointerId, y: e.clientY, from: pushFraction(frame) }
          e.currentTarget.setPointerCapture(e.pointerId)
        } else onOperate()
        return
      }
    }
    const guidePlane = frame.machine?.onHandle ? handlePosition(frame.machine.door)[1] : pickup
    const rimHeight = TABLE + (frame.machine ? TRAY_HEIGHT : 0.08)
    const p = project(e, recording ? guidePlane : pickup),
      rim = project(e, rimHeight)
    if (!p || !rim) return
    if (recording) {
      drag.current = { id: e.pointerId, object: 'tool', dx: 0, dz: 0, plane: guidePlane }
      onMove('tool', p.x, p.z)
    } else if (Math.hypot(p.x - layout.part[0], p.z - layout.part[1]) < 0.088) {
      drag.current = {
        id: e.pointerId,
        object: 'part',
        dx: layout.part[0] - p.x,
        dz: layout.part[1] - p.z,
        plane: pickup,
      }
    } else if (
      Math.abs(rim.x - layout.bin[0]) < (frame.machine ? 0.08 : 0.15) &&
      Math.abs(rim.z - layout.bin[1]) < 0.12
    ) {
      drag.current = {
        id: e.pointerId,
        object: 'bin',
        dx: layout.bin[0] - rim.x,
        dz: layout.bin[1] - rim.z,
        plane: rimHeight,
      }
    } else return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null
    if (pressDrag.current?.id === e.pointerId) pressDrag.current = null
  }
  return (
    <div
      className={
        'cell-canvas ' +
        (recording && !navigate ? 'teaching' : camera === 'cell' ? 'navigable' : '')
      }
      onPointerDownCapture={down}
      onPointerMove={(e) => {
        if (pressDrag.current?.id === e.pointerId) {
          onPush(pressDrag.current.from + (e.clientY - pressDrag.current.y) / 60)
          return
        }
        if (drag.current?.id !== e.pointerId) return
        const { object, dx, dz, plane } = drag.current,
          p = project(e, plane)
        if (p) onMove(object, p.x + dx, p.z + dz)
      }}
      onLostPointerCapture={endDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <SceneBoundary>
        <Canvas
          frameloop="demand"
          shadows
          dpr={[1, 1.75]}
          camera={{ near: 0.009, far: 35 }}
          gl={{ antialias: true, alpha: false }}
        >
          <color attach="background" args={['#dfe3e6']} />
          <fog attach="fog" args={['#e1e4e6', 3.3, 9]} />
          <CameraRig
            machine={layout.scene === 'machine'}
            pan={pan}
            resetView={resetView}
            view={camera}
            frame={frame}
            recording={recording}
            cameraRef={cameraRef}
          />
          <Lighting />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[70, 70]} />
            <meshStandardMaterial color="#ced3d5" roughness={0.85} />
          </mesh>
          <gridHelper args={[16, 64, '#acb8c2', '#bac3ca']} position={[0, 0.002, 0]} />
          {frame.machine ? (
            <MachineStation frame={frame} time={time} bin={layout.bin} />
          ) : (
            <>
              <Bench />
              <Crate x={layout.bin[0]} z={layout.bin[1]} />
            </>
          )}
          {path && <ToolPath frames={path} />}
          <group position={frame.part} rotation={[0, frame.partYaw, 0]}>
            {part.url ? (
              <Suspense fallback={null}>
                <CatalogMesh url={part.url} />
              </Suspense>
            ) : (
              <mesh geometry={bracket} castShadow receiveShadow>
                <meshStandardMaterial color="#f36a24" roughness={0.42} metalness={0.14} />
              </mesh>
            )}
          </group>
          <PackingRobot
            highlightedPad={pressingPad ? (pressingPad.aligned ? pressingPad.side : 1) : undefined}
            tip={frame.tip}
            closed={frame.closed}
            yaw={frame.yaw}
            contactHalfWidth={frame.holding ? part.gripHalfWidth : undefined}
          />
          {recording && camera === 'cell' && (!frame.machine || target) && (
            <mesh
              position={
                target
                  ? [target[0], target[1] + 0.002, target[2]]
                  : [frame.tip[0], TABLE + 0.005, frame.tip[2]]
              }
              rotation={[-Math.PI / 2, 0, 0]}
              renderOrder={2}
            >
              <ringGeometry args={[0.032, 0.036, 36]} />
              <meshBasicMaterial color="#131396" depthTest={false} />
            </mesh>
          )}
        </Canvas>
      </SceneBoundary>
    </div>
  )
}
