import { memo, useEffect, useMemo } from 'react'
import { Html } from '@react-three/drei'
import Block from './StationBlock'
import { CanvasTexture, SRGBColorSpace } from 'three'
import {
  CHAMBER,
  DOOR_TRAVEL,
  RUN_SECONDS,
  START_BUTTON,
  BUTTON_RADIUS,
  TRAY_HEIGHT,
  handlePosition,
} from './machine'
import { TABLE, type Frame, type Planar, type Point } from './model'

function Legend({
  text,
  at,
  width,
  flat = false,
}: {
  text: string
  at: Point
  width: number
  flat?: boolean
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#202b45'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.font = '600 66px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fafaf3'
    ctx.fillText(text, 256, 52, 465)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    return map
  }, [text])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={at} rotation={[flat ? -Math.PI / 2 : 0, 0, 0]}>
      <planeGeometry args={[width, (width * 96) / 512]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
}

const Fixture = memo(function Fixture() {
  return (
    <group>
      <Block
        at={[-0.06, TABLE - 0.023, 0.025]}
        size={[1, 0.046, 0.52]}
        color="#bbc5ca"
        metal={0.4}
      />
      {[-0.51, 0.39].map((x) => (
        <group key={x}>
          {[-0.18, 0.24].map((z) => (
            <group key={z}>
              <Block at={[x, 0.404, z]} size={[0.035, 0.77, 0.035]} color="#6e7c89" />
              <Block at={[x, 0.024, z]} size={[0.06, 0.048, 0.06]} color="#354051" />
            </group>
          ))}
          <Block at={[x, 0.23, 0.03]} size={[0.024, 0.035, 0.425]} color="#85909b" />
        </group>
      ))}
      <Block at={[-0.06, 0.763, 0.253]} size={[0.94, 0.027, 0.024]} color="#717e8d" />
      <group position={[CHAMBER.x, TABLE, CHAMBER.z]}>
        <Block at={[0.079, 0.013, 0]} size={[0.35, 0.026, 0.26]} color="#3a4558" />
        <Block at={[0, 0.029, 0]} size={[0.168, 0.012, 0.212]} color="#647588" />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Block at={[0.079, 0.071, s * 0.12]} size={[0.35, 0.094, 0.015]} color="#303f98" />
            <Block at={[0.079, 0.12, s * 0.113]} size={[0.35, 0.008, 0.011]} color="#aebdc6" />
            <Block at={[s * 0.088, 0.066, 0]} size={[0.012, 0.085, 0.226]} color="#3c507d" />
          </group>
        ))}
        <Block at={[0.17, 0.06, 0]} size={[0.153, 0.103, 0.226]} color="#768797" />
        <Block at={[0, 0.034, 0]} size={[0.125, 0.002, 0.174]} color="#c0cad0" />
        <Legend text="INSPECTION" at={[0.012, 0.074, 0.128]} width={0.112} />
        {Array.from({ length: 7 }, (_, i) => (
          <Block
            key={i}
            at={[0.119 + i * 0.014, 0.07, 0.128]}
            size={[0.006, 0.034, 0.002]}
            color="#23344e"
          />
        ))}
      </group>
      <Block
        at={[START_BUTTON[0], TABLE + 0.053, START_BUTTON[2]]}
        size={[0.083, 0.085, 0.095]}
        color="#526074"
      />
      <Legend
        text="START"
        at={[START_BUTTON[0], TABLE + 0.099, START_BUTTON[2] + 0.03]}
        width={0.042}
        flat
      />
    </group>
  )
})

const OutputTray = memo(function OutputTray({ bin: [x, z] }: { bin: Planar }) {
  return (
    <group position={[x, TABLE, z]}>
      <Block at={[0, TRAY_HEIGHT / 2, 0]} size={[0.15, TRAY_HEIGHT, 0.195]} color="#66829c" />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Block at={[s * 0.075, 0.016, 0]} size={[0.006, 0.03, 0.2]} color="#344ab6" />
          <Block at={[0, 0.016, s * 0.097]} size={[0.15, 0.03, 0.006]} color="#344ab6" />
        </group>
      ))}
      <Legend text="OUT" at={[0, 0.017, 0.101]} width={0.06} />
    </group>
  )
})

export default function MachineStation({
  frame,
  time,
  bin,
}: {
  frame: Frame
  time: number
  bin: Planar
}) {
  const state = frame.machine!
  const sinceStart = state.startedAt === null ? -1 : time - state.startedAt
  const running = sinceStart >= 0 && sinceStart < RUN_SECONDS
  const pushCue = state.step === 'start' || (state.buttonDepth ?? 0) > 0
  const depth = state.buttonDepth ?? (sinceStart >= 0 && sinceStart < 0.28 ? 0.006 : 0)
  const [hx, hy, hz] = handlePosition(state.door)
  return (
    <>
      <Fixture />
      <OutputTray bin={bin} />
      <group position={[CHAMBER.x + state.door * DOOR_TRAVEL, TABLE + 0.126, CHAMBER.z]}>
        <mesh>
          <boxGeometry args={[0.153, 0.005, 0.202]} />
          <meshStandardMaterial
            color="#a1d9e8"
            transparent
            opacity={0.34}
            depthWrite={false}
            roughness={0.17}
          />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s}>
            <Block at={[s * 0.079, 0, 0]} size={[0.009, 0.009, 0.218]} color="#c5cfd4" />
            <Block at={[0, 0, s * 0.105]} size={[0.164, 0.009, 0.01]} color="#d3d9d9" />
          </group>
        ))}
      </group>
      <Block at={[hx, hy, hz]} size={[0.024, 0.012, 0.059]} color="#df6c26" />
      {[-1, 1].map((s) => (
        <Block
          key={s}
          at={[hx, hy - 0.01, hz + s * 0.022]}
          size={[0.014, 0.02, 0.01]}
          color="#384554"
        />
      ))}
      <mesh position={[START_BUTTON[0], TABLE + 0.099, START_BUTTON[2]]}>
        <cylinderGeometry args={[BUTTON_RADIUS + 0.005, BUTTON_RADIUS + 0.006, 0.009, 32]} />
        <meshStandardMaterial color="#27334a" metalness={0.3} />
      </mesh>
      <mesh position={[START_BUTTON[0], START_BUTTON[1] - 0.009 - depth, START_BUTTON[2]]}>
        <cylinderGeometry args={[BUTTON_RADIUS, BUTTON_RADIUS, 0.018, 32]} />
        <meshStandardMaterial
          color="#38b27b"
          emissive="#198259"
          emissiveIntensity={pushCue || running ? 0.8 : 0.14}
        />
      </mesh>
      {pushCue && (
        <Html position={START_BUTTON} style={{ pointerEvents: 'none' }} zIndexRange={[2, 1]}>
          <span className="start-callout" aria-hidden="true">
            START
          </span>
        </Html>
      )}
      <Block at={[0.333, TABLE + 0.12, -0.07]} size={[0.02, 0.1, 0.02]} color="#344052" />
      <mesh position={[0.333, TABLE + 0.182, -0.07]}>
        <cylinderGeometry args={[0.015, 0.015, 0.043, 20]} />
        <meshStandardMaterial
          color={running ? '#ffb338' : '#50bda5'}
          emissive={running ? '#ff941b' : '#1f7e72'}
          emissiveIntensity={0.55}
        />
      </mesh>
    </>
  )
}
