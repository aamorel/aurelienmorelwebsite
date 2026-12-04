import { getPart } from './catalog'
import { useState } from 'react'
import { alignedGrasp, degrees, grasp, turn, type Take } from './model'

function Part({
  x,
  z,
  angle,
  outline,
  overlay,
}: {
  x: number
  z: number
  angle: number
  outline: string
  overlay: boolean
}) {
  return (
    <path
      transform={`translate(${x} ${z}) rotate(${(-angle * 180) / Math.PI})`}
      d={outline}
      fillRule="evenodd"
      fill={overlay ? '#d9dde140' : '#d9dde1'}
      stroke={overlay ? '#ad7956' : '#9299a6'}
      strokeWidth="1.4"
    />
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
  // A deleted take can occupy either slot, including after a change in another tab.
  const first = eligible.find((t) => t.id === pair[0]) || eligible.find((t) => t.id !== pair[1])!
  const second =
    eligible.find((t) => t.id === pair[1] && t.id !== first.id) ||
    eligible.find((t) => t.id !== first.id)!
  const selected = [first, second]
  const parts = selected.map((t) => getPart(t.layout.partId))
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
            {scene.slice(0, aligned && parts[0].id === parts[1].id ? 1 : 2).map((s, i) => (
              <Part
                key={i}
                outline={parts[i].outline}
                overlay={i === 1 && aligned}
                x={s.px * 1000}
                z={s.pz * 1000}
                angle={s.pa}
              />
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
                  d={[-1, 1]
                    .map(
                      (side) =>
                        `M${side * parts[i].gripHalfWidth * 1000} -12h${side * 15}v24h${-side * 15}Z`,
                    )
                    .join(' ')}
                  fill={i ? '#dd752921' : '#1528af28'}
                />
                <path
                  d={`M${-parts[i].gripHalfWidth * 1000 - 15} 0h-8v-25H${parts[i].gripHalfWidth * 1000 + 23}v25h-8`}
                />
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
              {t.name} · {parts[i].name}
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
                onChange={(e) =>
                  setPair(i ? [first.id, e.target.value] : [e.target.value, second.id])
                }
              >
                {eligible
                  .filter((v) => v.id !== selected[1 - i].id)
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
