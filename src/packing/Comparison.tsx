import { useState } from 'react'
import { alignedGrasp, degrees, grasp, turn, type Take } from './model'

function Part({ x, z, angle }: { x: number; z: number; angle: number }) {
  return (
    <g
      transform={`translate(${x} ${z}) rotate(${(-angle * 180) / Math.PI}) scale(1 -1)`}
      fill="#d9dde1"
      stroke="#9299a6"
      strokeWidth="1.4"
    >
      <path d="M-25 -65H25L32 -55V-33L17 -25V28L29 35V61L23 67H-23L-29 61V35L-17 28V-25L-32 -33V-55Z" />
      <circle cy="-46" r="10" fill="#f3f4f3" />
      <circle cy="49" r="10" fill="#f3f4f3" />
    </g>
  )
}
const colors = ['#11158d', '#bf490a']
export default function Comparison({
  takes,
  pair,
  setPair,
}: {
  takes: Take[]
  pair: [string, string]
  setPair: (p: [string, string]) => void
}) {
  const [aligned, setAligned] = useState(true)
  const eligible = takes.filter((t) => grasp(t))
  const selected = pair.map((id) => eligible.find((t) => t.id === id)!)
  const frames = selected.map((t) => grasp(t)!)
  const local = frames.map(alignedGrasp)
  const center = frames[0].part
  const scene = frames.map((f, i) => ({
    x: aligned ? local[i].x : f.tip[0] - center[0],
    z: aligned ? local[i].z : f.tip[2] - center[2],
    angle: aligned ? local[i].yaw : f.yaw,
    px: aligned ? 0 : f.part[0] - center[0],
    pz: aligned ? 0 : f.part[2] - center[2],
    pa: aligned ? 0 : f.partYaw,
  }))
  const minX = Math.min(...scene.map((s) => s.px)),
    maxX = Math.max(...scene.map((s) => s.px))
  const minZ = Math.min(...scene.map((s) => s.pz)),
    maxZ = Math.max(...scene.map((s) => s.pz))
  const boxW = Math.max(305, (maxX - minX) * 1000 + 170),
    boxH = Math.max(208, (maxZ - minZ) * 1000 + 175)
  const viewBox = [(minX + maxX) * 500 - boxW / 2, (minZ + maxZ) * 500 - boxH / 2, boxW, boxH].join(
    ' ',
  )
  const d =
    Math.hypot(local[1].x - local[0].x, local[1].y - local[0].y, local[1].z - local[0].z) * 1000
  return (
    <div className="work-grid">
      <section className="panel monitor">
        <div className="panel-head">
          <h2>
            <i className="square" />
            Grasp overlay
          </h2>
          <div className="segments">
            <button aria-pressed={!aligned} onClick={() => setAligned(false)}>
              World
            </button>
            <button aria-pressed={aligned} onClick={() => setAligned(true)}>
              Part aligned
            </button>
          </div>
        </div>
        <div className="analysis-plot">
          <div className="hud top-left">[ TOP VIEW ]</div>
          <svg
            viewBox={viewBox}
            aria-label={
              aligned
                ? 'Two grasps aligned at the part origin'
                : 'Two grasps in workcell coordinates'
            }
            role="img"
          >
            <defs>
              <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M10 0H0V10" fill="none" stroke="#ccd1db" strokeWidth=".45" />
              </pattern>
            </defs>
            <rect x="-2000" y="-2000" width="4000" height="4000" fill="url(#grid)" />
            {scene.slice(0, aligned ? 1 : 2).map((s, i) => (
              <Part key={i} x={s.px * 1000} z={s.pz * 1000} angle={s.pa} />
            ))}
            {scene.map((s, i) => (
              <g
                key={i}
                transform={`translate(${s.x * 1000} ${s.z * 1000}) rotate(${(-s.angle * 180) / Math.PI})`}
                fill="none"
                stroke={colors[i]}
                strokeWidth="2.4"
                strokeDasharray={i ? '5 2' : undefined}
              >
                <path
                  d="M-34 -12H-19V12H-34ZM19 -12H34V12H19Z"
                  fill={i ? '#dd752921' : '#1528af28'}
                />
                <path d="M-34 0H-42V-25H42V0H34" />
                <path d="M-6 0H6M0 -6V6" strokeDasharray="none" />
              </g>
            ))}
          </svg>
          <div className="hud bottom-left">Grid spacing · 10 mm</div>
        </div>
        <div className="legend">
          {selected.map((t, i) => (
            <span key={t.id}>
              <b style={{ color: colors[i] }}>{i ? 'B' : 'A'}</b>
              {t.name}
            </span>
          ))}
        </div>
      </section>
      <aside className="panel inspector">
        <div className="panel-head">
          <h2>
            <i className="square" />
            Grasp pair
          </h2>
        </div>
        <div className="side-body">
          <p>Inspect each take at its first successful grasp.</p>
          {selected.map((t, i) => (
            <label className="select-field" key={i}>
              <span>Grasp {i ? 'B' : 'A'}</span>
              <select
                value={t.id}
                onChange={(e) => setPair(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])}
              >
                {eligible
                  .filter((v) => v.id !== pair[1 - i])
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
              </select>
            </label>
          ))}
        </div>
        <div className="side-section">
          <h3>Part-relative difference</h3>
          <dl className="metrics">
            <div>
              <dt>Position</dt>
              <dd>
                {d.toFixed(1)} <small>mm</small>
              </dd>
            </div>
            <div>
              <dt>Wrist angle</dt>
              <dd>{Math.abs(degrees(turn(local[1].yaw - local[0].yaw)))}°</dd>
            </div>
          </dl>
          <p>
            Aligning the parts removes the change in their starting positions and rotations. The
            remaining gap shows how the grasps differ.
          </p>
        </div>
      </aside>
    </div>
  )
}
