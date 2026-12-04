import { useMemo, useState } from 'react'
import { getPart } from './catalog'
import { armAngles } from './kinematics'
import { atTime, duration, type Frame, type Take } from './model'

const channels = {
  shoulder: { label: 'Shoulder lift', definition: 'Upper-arm angle from vertically down.' },
  elbow: {
    label: 'Elbow flexion',
    definition: 'Angle between the upper arm and forearm. A straight elbow is 0°.',
  },
  wrist: {
    label: 'Wrist bend',
    definition: 'Angle between the forearm and the downward tool axis.',
  },
  yaw: { label: 'Tool yaw', definition: 'Gripper rotation about the workcell’s vertical axis.' },
}
type Channel = keyof typeof channels
const channelKeys = Object.keys(channels) as Channel[]
const angleText = (n: number) => Number(n.toFixed(1)) + '°'
const sampleCount = 240

export default function Telemetry({
  take,
  frame,
  time,
  seek,
}: {
  take: Take
  frame: Frame
  time: number
  seek: (t: number) => void
}) {
  const [channel, setChannel] = useState<Channel>('elbow')
  const total = duration(take)
  const angles = armAngles(frame)
  const trace = useMemo(() => {
    const values = Array.from(
      { length: sampleCount + 1 },
      (_, i) => armAngles(atTime(take.frames, (duration(take) * i) / sampleCount))[channel],
    )
    const low = Math.floor(Math.min(...values) / 10) * 10
    const high = Math.max(low + 10, Math.ceil(Math.max(...values) / 10) * 10)
    const y = (v: number) => 100 * (1 - (v - low) / (high - low))
    const path = values
      .map((value, i) => {
        const start = i === 0 || (channel === 'yaw' && Math.abs(value - values[i - 1]) > 180)
        return (start ? 'M' : 'L') + i + ' ' + y(value).toFixed(2)
      })
      .join(' ')
    return { low, high, path }
  }, [take, channel])
  return (
    <section className="telemetry" aria-label="Trajectory inspector">
      <div className="telemetry-head">
        <h3>Right arm telemetry</h3>
        <span>
          {take.name} · {getPart(take.layout.partId).name}
        </span>
      </div>
      <div className="angle-channels" role="group" aria-label="Angle to plot">
        {channelKeys.map((k) => (
          <button key={k} aria-pressed={channel === k} onClick={() => setChannel(k)}>
            <span>{channels[k].label}</span>
            <strong>{angleText(angles[k])}</strong>
          </button>
        ))}
      </div>
      <div className="trace-panel">
        <div className="plot-scale" aria-hidden="true">
          <span>{trace.high}°</span>
          <span>{trace.low}°</span>
        </div>
        <div className="angle-plot">
          <svg
            viewBox={`0 0 ${sampleCount} 100`}
            preserveAspectRatio="none"
            role="img"
            aria-label={channels[channel].label + ' over time'}
          >
            <path
              d={trace.path}
              fill="none"
              stroke="var(--blue)"
              strokeWidth="1.8"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <i className="plot-cursor" style={{ left: (total ? (time / total) * 100 : 0) + '%' }} />
          <input
            aria-label="Inspect trajectory time"
            aria-valuetext={
              time.toFixed(2) +
              ' seconds, ' +
              channels[channel].label +
              ' ' +
              angleText(angles[channel])
            }
            type="range"
            min="0"
            max={total}
            step=".001"
            value={time}
            onChange={(e) => seek(+e.target.value)}
          />
        </div>
      </div>
      <div className="plot-times">
        <span>0 s</span>
        <span>{total.toFixed(1)} s</span>
      </div>
      <p className="angle-definition">{channels[channel].definition} Drag the plot to scrub.</p>
      <dl className="pose-strip">
        <div>
          <dt>Tool XYZ · mm</dt>
          <dd>{frame.tip.map((v) => Math.round(v * 1000)).join(' / ')}</dd>
        </div>
        <div>
          <dt>Gripper</dt>
          <dd>{frame.closed ? 'Closed' : 'Open'}</dd>
        </div>
        <div>
          <dt>Part</dt>
          <dd>
            {frame.holding
              ? 'Held'
              : frame.machine?.step === 'done'
                ? 'Unloaded'
                : frame.machine &&
                    ['close', 'start', 'running', 'reopen', 'retrieve'].includes(frame.machine.step)
                  ? 'In chamber'
                  : frame.packed
                    ? 'Packed'
                    : 'Free'}
          </dd>
        </div>
      </dl>
    </section>
  )
}
