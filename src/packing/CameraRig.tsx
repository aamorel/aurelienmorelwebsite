import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { MOUSE, TOUCH, PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { rotate, type Frame } from './model'

export type CameraView = 'cell' | 'torso' | 'wrist'
type Bookmark = { eye: Vector3; target: Vector3; recording: boolean; resetView: number }

export default function CameraRig({
  machine,
  view,
  frame,
  recording,
  resetView,
  pan,
  cameraRef,
}: {
  machine: boolean
  view: CameraView
  frame: Frame
  pan: boolean
  recording: boolean
  resetView: number
  cameraRef: RefObject<PerspectiveCamera | null>
}) {
  const { camera, gl, size, invalidate } = useThree()
  const cam = camera as PerspectiveCamera
  const controlsRef = useRef<OrbitControls | null>(null)
  const bookmark = useRef<Bookmark | null>(null)
  useLayoutEffect(() => {
    cameraRef.current = cam
    if (view !== 'cell') return
    const target = machine
      ? new Vector3(-0.015, recording ? 0.91 : 1.13, recording ? 0.015 : -0.09)
      : recording
        ? new Vector3(-0.1, 0.92, 0.03)
        : new Vector3(-0.21, 0.75, -0.04)
    const direction = machine
      ? new Vector3(-0.69, recording ? 2.3 : 1.16, 2.1)
      : recording
        ? new Vector3(-0.6, 1.65, 1.52)
        : new Vector3(-1.18, 0.7, 2.45)
    const span = Math.max(
      machine ? (recording ? 0.48 : 1.08) : recording ? 0.72 : 1.87,
      (machine ? 1.08 : recording ? 1.32 : 1.86) / (size.width / size.height),
    )
    cam.fov = 34
    cam.up.set(0, 1, 0)
    cam.position
      .copy(target)
      .addScaledVector(direction.normalize(), span / (2 * Math.tan((cam.fov * Math.PI) / 360)))
    const saved = bookmark.current
    if (saved && saved.recording === recording && saved.resetView === resetView) {
      cam.position.copy(saved.eye)
      target.copy(saved.target)
    }
    cam.updateProjectionMatrix()
    const controls = new OrbitControls(cam, gl.domElement)
    controlsRef.current = controls
    controls.target.copy(target)
    controls.cursor.set(0, 0.85, 0)
    controls.maxTargetRadius = 1.6
    controls.minDistance = 0.16
    controls.maxDistance = 7
    controls.maxPolarAngle = Math.PI * 0.49
    controls.update()
    cam.updateMatrixWorld()
    invalidate()
    const changed = () => {
      bookmark.current = {
        eye: cam.position.clone(),
        target: controls.target.clone(),
        recording,
        resetView,
      }
      invalidate()
    }
    controls.addEventListener('change', changed)
    return () => {
      controls.removeEventListener('change', changed)
      controlsRef.current = null
      controls.dispose()
    }
  }, [cam, cameraRef, gl, view, size.width, size.height, recording, resetView, invalidate, machine])

  useLayoutEffect(() => {
    const controls = controlsRef.current
    if (!controls) return
    controls.mouseButtons.LEFT = pan ? MOUSE.PAN : MOUSE.ROTATE
    controls.touches.ONE = pan ? TOUCH.PAN : TOUCH.ROTATE
  }, [pan, view, recording, resetView, size.width, size.height])

  const wrist = view === 'wrist' ? frame : null
  useLayoutEffect(() => {
    if (view === 'cell') return
    if (wrist) {
      const [x, y, z] = wrist.tip
      const [dx, dz] = rotate([0, 0.085], wrist.yaw)
      const [ux, uz] = rotate([0, -1], wrist.yaw)
      cam.up.set(ux, 0, uz)
      cam.position.set(x + dx, y + 0.092, z + dz)
      cam.lookAt(x, y - 0.012, z)
      cam.fov = 74
    } else {
      cam.up.set(0, 1, 0)
      cam.position.set(-0.048, 1.256, -0.255)
      cam.lookAt(-0.08, 0.825, 0.09)
      cam.fov = 79
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    invalidate()
  }, [cam, view, wrist, size.width, size.height, invalidate])
  return null
}
