import type { Point } from './model'

export default function Block({
  at,
  size,
  color,
  metal = 0.1,
}: {
  at: Point
  size: Point
  color: string
  metal?: number
}) {
  return (
    <mesh position={at} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} metalness={metal} roughness={0.48} />
    </mesh>
  )
}
