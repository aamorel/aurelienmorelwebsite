import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react'
import {
  atTime,
  bound,
  degrees,
  duration,
  grasp,
  HIGH,
  INITIAL,
  moveTool,
  PICK,
  shiftedLayout,
  SAMPLES,
  startFrame,
  toggleGrip,
  type Frame,
  type Layout,
  type Point,
  type Take,
} from './model'
import Comparison from './Comparison'
import { Icon } from './marks'

const Cell = lazy(() => import('./Cell'))
const key = 'packing-cell.takes.v1'
const seconds = (v: number) => v.toFixed(1) + ' s'
const vec = (v: unknown, n: number) =>
  Array.isArray(v) && v.length === n && v.every(Number.isFinite)
function readTakes(): Take[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter(
      (t: Take) =>
        t &&
        typeof t.id === 'string' &&
        typeof t.name === 'string' &&
        t.layout &&
        vec(t.layout.part, 2) &&
        vec(t.layout.bin, 2) &&
        Number.isFinite(t.layout.angle) &&
        Array.isArray(t.frames) &&
        t.frames.length >= 2 &&
        t.frames.every(
          (f, i) =>
            f &&
            Number.isFinite(f.t) &&
            (i === 0 ? f.t === 0 : f.t >= t.frames[i - 1].t) &&
            vec(f.tip, 3) &&
            vec(f.part, 3) &&
            Number.isFinite(f.yaw) &&
            Number.isFinite(f.partYaw) &&
            [f.closed, f.holding, f.packed].every((v) => typeof v === 'boolean'),
        ),
    )
  } catch {
    return []
  }
}

const Trace = memo(function Trace({ take }: { take: Take }) {
  const total = duration(take)
  const points = Array.from({ length: 36 }, (_, i) => {
    const f = atTime(take.frames, (total * i) / 35)
    return 3 + i * 1.6 + ',' + (25 - (f.tip[1] - PICK) * 67)
  }).join(' ')
  return (
    <svg className="trace" viewBox="0 0 62 32" aria-hidden="true">
      <path d="M0 26H62M0 16H62M0 6H62" stroke="currentColor" opacity=".14" />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
})

export default function App() {
  const [mine, setMine] = useState(readTakes)
  const takes = [...mine, ...SAMPLES]
  const [selected, setSelected] = useState('reference')
  const take = takes.find((t) => t.id === selected) || SAMPLES[0]
  const [layout, setLayout] = useState<Layout>(INITIAL)
  const [changed, setChanged] = useState(false)
  const [live, setLive] = useState<Frame>(() => startFrame(INITIAL))
  const liveRef = useRef(live)
  const [recording, setRecording] = useState(false)
  const buffer = useRef<Frame[]>([])
  const goal = useRef<Point>(live.tip)
  const began = useRef(0)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const playOrigin = useRef(0)
  const [camera, setCamera] = useState<'cell' | 'wrist'>('cell')
  const [tab, setTab] = useState<'workcell' | 'compare'>('workcell')
  const [pair, setPair] = useState<[string, string]>(['reference', 'offset'])
  const [showPath, setShowPath] = useState(true)
  const [storageNote, setStorageNote] = useState('')
  const total = duration(take)
  const edit = changed || recording
  const frame = edit ? live : atTime(take.frames, time)
  const layoutShown = edit ? layout : take.layout
  const capture = grasp(take)
  useEffect(() => {
    if (!recording && !playing) return
    let id = 0
    let previous = performance.now()
    const tick = (now: number) => {
      const dt = (now - previous) / 1000
      if (dt < 0.029) {
        id = window.requestAnimationFrame(tick)
        return
      }
      previous = now
      if (recording) {
        const f = liveRef.current
        const [x, y, z] = goal.current
        const distance = Math.hypot(x - f.tip[0], y - f.tip[1], z - f.tip[2])
        if (distance > 0.00001) {
          const u = Math.min(1, (0.75 * Math.min(dt, 0.08)) / distance)
          write(
            moveTool(f, [
              f.tip[0] + u * (x - f.tip[0]),
              f.tip[1] + u * (y - f.tip[1]),
              f.tip[2] + u * (z - f.tip[2]),
            ]),
          )
        }
        setTime(Math.max(0, (now - began.current) / 1000))
      } else {
        const t = Math.min(total, (now - playOrigin.current) / 1000)
        setTime(t)
        if (t === total) {
          setPlaying(false)
          return
        }
      }
      id = window.requestAnimationFrame(tick)
    }
    id = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(id)
  }, [playing, recording, total])
  useEffect(() => {
    const pause = () => {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  const place = (f: Frame) => {
    liveRef.current = f
    setLive(f)
  }
  function write(f: Frame) {
    const t = (performance.now() - began.current) / 1000
    const last = buffer.current[buffer.current.length - 1]
    if (t - last.t > 0.1) buffer.current.push({ ...last, t: t - 0.001 })
    const next = { ...f, t }
    buffer.current.push(next)
    place(next)
  }
  function choose(t: Take) {
    setSelected(t.id)
    setLayout(t.layout)
    setTime(0)
    setPlaying(false)
    setChanged(false)
  }
  function seek(t: number) {
    setChanged(false)
    setLayout(take.layout)
    setPlaying(false)
    setTime(t)
  }
  function play() {
    if (playing) {
      setPlaying(false)
      return
    }
    const from = time >= total || changed ? 0 : time
    seek(from)
    playOrigin.current = performance.now() - from * 1000
    setPlaying(true)
  }
  function changeLayout(next: Layout) {
    setPlaying(false)
    setTime(0)
    setLayout(next)
    setChanged(true)
    place(startFrame(next))
  }
  function start() {
    const initial = startFrame(layoutShown)
    setTab('workcell')
    setCamera('cell')
    setPlaying(false)
    setLayout(layoutShown)
    setChanged(false)
    goal.current = [...initial.tip]
    buffer.current = [initial]
    place(initial)
    began.current = performance.now()
    setTime(0)
    setRecording(true)
  }
  function finish() {
    const end = Math.max(0.01, (performance.now() - began.current) / 1000)
    const frames = [...buffer.current, { ...liveRef.current, t: end }]
    const saved: Take = {
      id: crypto.randomUUID(),
      name: `Take ${String(mine.length + 1).padStart(2, '0')}`,
      layout,
      frames,
    }
    const next = [saved, ...mine]
    setMine(next)
    setRecording(false)
    choose(saved)
    buffer.current = []
    if (grasp(saved)) setPair([saved.id, pair[0]])
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setStorageNote('')
    } catch {
      setStorageNote('Browser storage is full or unavailable. New takes are available in this tab.')
    }
  }
  function aim(x: number, z: number) {
    goal.current = [bound(x, -0.45, 0.31), goal.current[1], bound(z, -0.13, 0.24)]
  }
  function lift(y: number) {
    goal.current = [goal.current[0], y, goal.current[2]]
  }
  function goCompare() {
    setPlaying(false)
    setTab('compare')
  }
  const stateLabel = recording
    ? 'Recording'
    : changed
      ? 'Scene edited'
      : playing
        ? 'Playing'
        : time === 0
          ? 'Standby'
          : 'Paused'
  return (
    <div className="packing">
      <header className="mast">
        <div className="mast-inner">
          <div className="wordmark">
            <span className="mark">
              <Icon name="lab" size={27} />
            </span>
            motion lab
          </div>
          <nav aria-label="Lab views">
            <button
              aria-current={tab === 'workcell' ? 'page' : undefined}
              onClick={() => setTab('workcell')}
            >
              Workcell
            </button>
            <button
              disabled={recording}
              aria-current={tab === 'compare' ? 'page' : undefined}
              onClick={goCompare}
            >
              Grasp comparison
            </button>
          </nav>
          <span className="author">Aurélien Morel</span>
        </div>
      </header>
      <main>
        <div className="title-row">
          <div>
            <div className="eyebrow">
              <span className="swatches" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>{' '}
              [ Robotics prototype ]
            </div>
            <h1>{tab === 'workcell' ? 'Packing cell' : 'Grasp comparison'}</h1>
            <p>
              {tab === 'workcell'
                ? 'Guide a G1-style manipulator through a pick-and-place cycle.'
                : 'Compare two gripper poses at contact, in world or part coordinates.'}
            </p>
          </div>
          <button
            className={'primary record-button ' + (recording ? 'is-recording' : '')}
            onClick={recording ? finish : start}
          >
            <Icon name={recording ? 'stop' : 'record'} />
            {recording ? 'Finish recording' : 'Record demo'}
          </button>
        </div>
        {tab === 'compare' ? (
          <Comparison takes={takes} pair={pair} setPair={setPair} />
        ) : (
          <div className="work-grid">
            <section className="panel monitor" aria-label="Simulation and playback">
              <div className="panel-head">
                <h2>
                  <i className="square" />
                  Cell monitor
                </h2>
                <div className="segments">
                  <button aria-pressed={camera === 'cell'} onClick={() => setCamera('cell')}>
                    <Icon name="cell" size={15} />
                    Cell view
                  </button>
                  <button
                    disabled={recording}
                    aria-pressed={camera === 'wrist'}
                    onClick={() => setCamera('wrist')}
                  >
                    <Icon name="camera" size={15} />
                    Wrist camera
                  </button>
                </div>
              </div>
              <div className="viewport">
                <Suspense fallback={<div className="scene-error">Loading workcell…</div>}>
                  <Cell
                    path={!edit && showPath && camera === 'cell' ? take.frames : undefined}
                    frame={frame}
                    layout={layoutShown}
                    camera={camera}
                    recording={recording}
                    editable={!recording && !playing && time === 0}
                    onMove={(object, x, z) => {
                      if (object === 'tool') {
                        if (recording) aim(x, z)
                      } else changeLayout(shiftedLayout(layoutShown, object, x, z))
                    }}
                  />
                </Suspense>
                <div className="hud top-left">
                  <i className={recording ? 'dot rec' : 'dot'} />
                  {stateLabel}
                </div>
                <div className="hud top-right">
                  {camera === 'cell' ? 'CAM 01 / CELL' : 'CAM 02 / WRIST'}
                </div>
                {camera === 'wrist' && <div className="reticle" aria-hidden="true" />}
                <div className="axis" aria-hidden="true" hidden={camera === 'wrist'}>
                  <svg viewBox="0 0 52 46">
                    <path d="M21 29V6m0 23 22-6m-22 6L5 37" fill="none" stroke="currentColor" />
                    <text x="19" y="6">
                      Y
                    </text>
                    <text x="42" y="22">
                      X
                    </text>
                    <text x="0" y="43">
                      Z
                    </text>
                  </svg>
                </div>
                <div className="hud bottom-right">
                  {frame.holding
                    ? 'Part held'
                    : frame.packed
                      ? 'Part packed'
                      : frame.closed
                        ? 'Jaws closed'
                        : 'Jaws open'}
                </div>
              </div>
              <div className="transport">
                <div className="timeline-title">
                  <h3>{recording ? 'Live capture' : 'Trajectory replay'}</h3>
                  <span className="timecode">
                    {seconds(time)}
                    {!recording && ' / ' + seconds(total)}
                  </span>
                </div>
                {recording ? (
                  <p className="capture-note">
                    <i className="dot rec" /> Capturing tool pose, jaw state, and part motion
                  </p>
                ) : (
                  <>
                    <div className="play-row">
                      <button
                        className="play-button"
                        aria-label={playing ? 'Pause replay' : 'Play recording'}
                        onClick={play}
                      >
                        <Icon name={playing ? 'pause' : 'play'} />
                      </button>
                      <div className="scrubber">
                        <input
                          type="range"
                          min="0"
                          max={total}
                          step="0.001"
                          value={changed ? 0 : time}
                          aria-label="Replay position"
                          style={
                            { '--progress': (time / total) * 100 + '%' } as React.CSSProperties
                          }
                          onChange={(e) => seek(+e.target.value)}
                        />
                        {capture && (
                          <span
                            className="grasp-tick"
                            style={{ left: (capture.t / total) * 100 + '%' }}
                          />
                        )}
                      </div>
                      <button
                        className="rewind"
                        aria-label="Rewind to start"
                        title="Rewind to start"
                        onClick={() => seek(0)}
                      >
                        <Icon name="seek" size={17} />
                      </button>
                    </div>
                    <div className="timeline-foot">
                      <label className="path-toggle">
                        <input
                          type="checkbox"
                          checked={showPath}
                          disabled={changed || camera === 'wrist'}
                          onChange={(e) => setShowPath(e.target.checked)}
                        />{' '}
                        Show tool path
                      </label>
                      {capture && (
                        <button onClick={() => seek(capture.t)}>
                          <i className="event-mark" />
                          Jump to grasp
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </section>
            <aside className="panel inspector">
              {recording ? (
                <>
                  <div className="panel-head">
                    <h2>
                      <i className="square orange" />
                      Tool controls
                    </h2>
                    <Icon name="sliders" />
                  </div>
                  <div className="side-body">
                    <p>Click or drag on the work surface to move the gripper.</p>
                    <div className="two-buttons">
                      <button onClick={() => aim(live.part[0], live.part[2])}>Over part</button>
                      <button onClick={() => aim(layout.bin[0], layout.bin[1])}>Over bin</button>
                    </div>
                    <label className="range-field">
                      <span>
                        Height <output>{Math.round((live.tip[1] - PICK) * 1000)} mm</output>
                      </span>
                      <input
                        type="range"
                        min={PICK}
                        max={HIGH}
                        step=".001"
                        value={live.tip[1]}
                        onChange={(e) => lift(+e.target.value)}
                      />
                    </label>
                    <div className="range-ends">
                      <button onClick={() => lift(PICK)}>Lower to part</button>
                      <button onClick={() => lift(HIGH)}>Lift clear</button>
                    </div>
                    <label className="range-field">
                      <span>
                        Wrist angle <output>{degrees(live.yaw)}°</output>
                      </span>
                      <input
                        type="range"
                        min="-180"
                        max="180"
                        value={degrees(live.yaw)}
                        onChange={(e) =>
                          write(
                            moveTool(
                              liveRef.current,
                              liveRef.current.tip,
                              (+e.target.value * Math.PI) / 180,
                            ),
                          )
                        }
                      />
                    </label>
                    <button
                      className="primary full"
                      onClick={() => write(toggleGrip(liveRef.current, layout.bin))}
                    >
                      <Icon name="grip" />
                      {live.closed ? 'Open gripper' : 'Close gripper'}
                    </button>
                    <p className="action-note" role="status">
                      {live.holding
                        ? 'Part held. Lift clear and move over the bin.'
                        : live.packed
                          ? 'Part packed. Finish recording to replay this take.'
                          : live.closed
                            ? 'Grasp missed. Open the jaws and adjust the approach.'
                            : 'Lower around the orange part, then close the jaws.'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="panel-head">
                    <h2>
                      <i className="square" />
                      Demonstrations
                    </h2>
                    <span className="count">{String(takes.length).padStart(2, '0')}</span>
                  </div>
                  <div className="take-list">
                    {takes.map((t) => (
                      <button
                        key={t.id}
                        className="take-row"
                        aria-pressed={t.id === take.id}
                        onClick={() => choose(t)}
                      >
                        <Trace take={t} />
                        <span>
                          <strong>{t.name}</strong>
                          <small>
                            {t.sample ? 'Sample' : 'Recorded'} · {seconds(duration(t))}
                          </small>
                        </span>
                        <i className="radio-dot" />
                      </button>
                    ))}
                  </div>
                  <div className="side-section setup">
                    <h3>Scene setup</h3>
                    <p>Drag the orange part or blue bin in the cell view before recording.</p>
                    <div className="two-buttons">
                      <button
                        onClick={() => {
                          setCamera('cell')
                          changeLayout({ ...layoutShown, angle: layoutShown.angle + Math.PI / 6 })
                        }}
                      >
                        <Icon name="rotate" size={15} />
                        Rotate part
                      </button>
                      <button
                        onClick={() => {
                          setCamera('cell')
                          changeLayout(INITIAL)
                        }}
                      >
                        Reset scene
                      </button>
                    </div>
                  </div>
                  <div className="side-section compare-launch">
                    <span className="overlap-icon" aria-hidden="true">
                      <i />
                      <i />
                    </span>
                    <h3>Compare grasps</h3>
                    <p>Align two takes on the part to inspect the difference at contact.</p>
                    <button className="outline" onClick={goCompare}>
                      <Icon name="layers" size={16} />
                      Open comparison
                    </button>
                  </div>
                </>
              )}
            </aside>
          </div>
        )}
        {storageNote && <p role="status">{storageNote}</p>}
        <footer>
          <span>
            <i className="footer-line" />
            Independent simulation by Aurélien Morel
          </span>
          <a
            href="https://bleu-robotics.com/blog/novares-packing-1-hour-trial"
            target="_blank"
            rel="noreferrer"
          >
            Inspired by Bleu Robotics’ packing trial ↗
          </a>
        </footer>
      </main>
    </div>
  )
}
