import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState } from 'react'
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
  TABLE,
  type Frame,
  type Layout,
  type Point,
  type Scene,
  type Take,
} from './model'
import { useRecordings } from './useRecordings'
import type { CameraView } from './CameraRig'
import Telemetry from './Telemetry'
import { PACKING_PARTS, getPart } from './catalog'
import Comparison from './Comparison'
import { Icon } from './marks'
import MachineCycle from './MachineCycle'
import {
  approach,
  buttonPad,
  contactMachine,
  DOOR_TRAVEL,
  CHAMBER,
  handlePosition,
  MACHINE_LAYOUT,
  MACHINE_SAMPLE,
  machineCommand,
  moveMachineTool,
  pushHeight,
} from './machine'

const Cell = lazy(() => import('./Cell'))
const cameraViews: { view: CameraView; label: string }[] = [
  { view: 'cell', label: 'Cell view' },
  { view: 'torso', label: 'Torso camera' },
  { view: 'wrist', label: 'Wrist camera' },
]
const seconds = (v: number) => v.toFixed(1) + ' s'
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

const sceneNames = { packing: 'Packing cell', machine: 'Machine tending' }
const scenes: Scene[] = ['packing', 'machine']
const sceneSamples = { packing: SAMPLES, machine: [MACHINE_SAMPLE] }
type SceneBookmark = { selected: string; draft?: Layout }

export default function App() {
  const [scene, setScene] = useState<Scene>('packing')
  const recordings = useRecordings()
  const bookmarks = useRef<Partial<Record<Scene, SceneBookmark>>>({})
  return (
    <Workspace
      key={scene}
      scene={scene}
      recordings={recordings}
      focusScene={Object.keys(bookmarks.current).length > 0}
      bookmark={bookmarks.current[scene]}
      switchScene={(next, bookmark) => {
        bookmarks.current[scene] = bookmark
        setScene(next)
      }}
    />
  )
}

function Workspace({
  scene,
  recordings,
  focusScene,
  bookmark,
  switchScene,
}: {
  scene: Scene
  recordings: ReturnType<typeof useRecordings>
  focusScene: boolean
  bookmark?: SceneBookmark
  switchScene: (next: Scene, bookmark: SceneBookmark) => void
}) {
  const machine = scene === 'machine'
  const initialLayout = machine ? MACHINE_LAYOUT : INITIAL
  const samples = sceneSamples[scene]
  const { editRecording, storageNote } = recordings
  const mine = useMemo(
    () => recordings.mine.filter((t) => (t.layout.scene ?? 'packing') === scene),
    [recordings.mine, scene],
  )
  const [removed, setRemoved] = useState<Take | null>(null)
  const takes = useMemo(() => [...mine, ...samples], [mine, samples])
  const [selected, setSelected] = useState(bookmark?.selected ?? samples[0].id)
  const take = takes.find((t) => t.id === selected) || samples[0]
  const [layout, setLayout] = useState<Layout>(bookmark?.draft ?? take.layout)
  const [changed, setChanged] = useState(Boolean(bookmark?.draft))
  const [live, setLive] = useState<Frame>(() => startFrame(layout))
  const liveRef = useRef(live)
  const [recording, setRecording] = useState(false)
  const buffer = useRef<Frame[]>([])
  const goal = useRef<Point>(live.tip)
  const waypoints = useRef<Point[]>([])
  const [guidedMove, setGuidedMove] = useState(false)
  const began = useRef(0)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const playOrigin = useRef(0)
  const [camera, setCamera] = useState<CameraView>('cell')
  const [viewTool, setViewTool] = useState<'guide' | 'orbit' | 'pan'>('orbit')
  const [resetView, setResetView] = useState(0)
  const [inspecting, setInspecting] = useState(false)
  const [tab, setTab] = useState<'workcell' | 'compare'>('workcell')
  const [pair, setPair] = useState<[string, string]>([samples[0].id, samples[1]?.id ?? ''])
  const canCompare = useMemo(() => takes.filter((t) => grasp(t)).length >= 2, [takes])
  const [showPath, setShowPath] = useState(!machine)
  const total = duration(take)
  const edit = changed || recording
  const frame = edit ? live : atTime(take.frames, time)
  const layoutShown = edit ? layout : take.layout
  const part = getPart(layoutShown.partId)
  const pickup = TABLE + part.restHeight
  const capture = useMemo(() => grasp(take), [take])
  const startPress = useMemo(
    () =>
      machine ? take.frames.find((f) => f.machine?.startedAt != null)?.machine?.startedAt : null,
    [machine, take],
  )
  useEffect(() => {
    document.title = sceneNames[scene] + ' · Motion Lab'
  }, [scene])
  useEffect(() => {
    if (!canCompare && tab === 'compare') setTab('workcell')
  }, [canCompare, tab])
  useEffect(() => {
    if (!recording && selected !== take.id) choose(take)
  }, [recording, selected, take])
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
          const pressing =
            f.machine?.step === 'start' &&
            buttonPad(f).aligned &&
            f.tip[1] <= pushHeight(0) + 0.002 &&
            y < f.tip[1]
          const speed = pressing ? 0.045 : f.machine?.buttonDepth ? 0.065 : 0.75
          const u = Math.min(1, (speed * Math.min(dt, 0.08)) / distance)
          const next: Point = [
            f.tip[0] + u * (x - f.tip[0]),
            f.tip[1] + u * (y - f.tip[1]),
            f.tip[2] + u * (z - f.tip[2]),
          ]
          const t = (performance.now() - began.current) / 1000
          const moved = machine
            ? moveMachineTool(f, next, f.yaw, layout, t)
            : moveTool(f, next, f.yaw, layout.partId)
          write(moved, t)
          if (f.machine?.step === 'start' && moved.machine?.step === 'running') {
            waypoints.current = []
            goal.current = [moved.tip[0], pushHeight(0) + 0.035, moved.tip[2]]
          }
        } else if (waypoints.current.length) {
          goal.current = waypoints.current.shift()!
        } else {
          setGuidedMove(false)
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
  }, [playing, recording, total, layout, machine])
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
  function write(f: Frame, t = (performance.now() - began.current) / 1000) {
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
    setInspecting(false)
    setViewTool('orbit')
    setPlaying(false)
    setTime(0)
    setLayout(next)
    setChanged(true)
    place(startFrame(next))
  }
  function start() {
    const initial = startFrame(layoutShown)
    setTab('workcell')
    setViewTool('guide')
    setCamera('cell')
    setPlaying(false)
    setLayout(layoutShown)
    setChanged(false)
    goal.current = [...initial.tip]
    waypoints.current = []
    setGuidedMove(false)
    buffer.current = [initial]
    place(initial)
    began.current = performance.now()
    setTime(0)
    setRecording(true)
  }
  function finish() {
    const end = Math.max(0.01, (performance.now() - began.current) / 1000)
    const frames = [...buffer.current, { ...liveRef.current, t: end }]
    const nextNumber =
      mine.reduce((n, t) => Math.max(n, Number(/^Take (\d+)$/.exec(t.name)?.[1]) || 0), 0) + 1
    const saved: Take = {
      id: crypto.randomUUID(),
      name: `Take ${String(nextNumber).padStart(2, '0')}`,
      layout,
      frames,
    }
    editRecording(saved.id, saved)
    setRemoved(null)
    setRecording(false)
    setViewTool('orbit')
    setInspecting(true)
    choose(saved)
    buffer.current = []
    if (grasp(saved)) setPair([saved.id, pair[0]])
  }
  function removeTake(t: Take) {
    if (t.sample) return
    editRecording(t.id, null)
    if (selected === t.id) choose(mine.find((other) => other.id !== t.id) || samples[0])
    setRemoved(t)
  }
  function aim(x: number, z: number) {
    waypoints.current = []
    setGuidedMove(false)
    if (liveRef.current.machine?.onHandle) {
      goal.current = handlePosition(bound((x - CHAMBER.x) / DOOR_TRAVEL, 0, 1))
      return
    }
    goal.current = [bound(x, -0.45, 0.31), goal.current[1], bound(z, -0.13, 0.24)]
  }
  function lift(y: number) {
    waypoints.current = []
    setGuidedMove(false)
    goal.current = [goal.current[0], y, goal.current[2]]
  }
  function pushButton(fraction: number) {
    const f = liveRef.current
    if (f.machine?.step !== 'start' || guidedMove || !machineCommand(f, layout, f.t)?.atContact)
      return
    goal.current = [f.tip[0], pushHeight(fraction), f.tip[2]]
  }
  function operateMachine() {
    const f = liveRef.current
    const t = (performance.now() - began.current) / 1000
    const command = machineCommand(f, layout, t)
    if (!command || guidedMove) return
    setViewTool('guide')
    if (f.machine!.onHandle || !command.atContact) {
      const points = f.machine!.onHandle ? [command.target] : approach(command.target, f.tip)
      goal.current = points[0]
      waypoints.current = points.slice(1)
      if (f.yaw !== command.yaw) write(moveMachineTool(f, f.tip, command.yaw, layout), t)
      setGuidedMove(true)
    } else if (f.machine!.step !== 'start') {
      const next = contactMachine(f, layout, t)
      write(next, t)
      goal.current = next.tip
    }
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
              disabled={recording || !canCompare}
              title={!canCompare ? 'Record a second grasp to compare takes' : undefined}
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
        <div className={'title-row' + (tab === 'workcell' ? ' scene-header' : '')}>
          <div className="eyebrow">
            <span className="swatches" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>{' '}
            {tab === 'workcell' ? 'Choose scene' : '[ Robotics prototype ]'}
          </div>
          {tab === 'workcell' ? (
            <div className="scene-heading">
              <h1 className="screen-reader-only">{sceneNames[scene]}</h1>
              <div className="scene-choices" role="group" aria-label="Workcell scene">
                {scenes.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={option === scene}
                    autoFocus={focusScene && option === scene}
                    disabled={recording}
                    title={recording ? 'Finish recording to switch scenes' : undefined}
                    onClick={() =>
                      option !== scene &&
                      switchScene(option, { selected, draft: changed ? layout : undefined })
                    }
                  >
                    <Icon name={option} size={19} />
                    {sceneNames[option]}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <h1>Grasp comparison</h1>
          )}
          <p>
            {tab === 'workcell'
              ? machine
                ? 'Load the chamber, push Start with a gripper tip, then unload after five seconds.'
                : 'Guide a G1-style manipulator through a pick-and-place cycle.'
              : 'Compare two gripper poses at contact, in world or part coordinates.'}
          </p>
          <button
            className={'primary record-button ' + (recording ? 'is-recording' : '')}
            onClick={recording ? finish : start}
          >
            <Icon name={recording ? 'stop' : 'record'} />
            {recording ? 'Finish recording' : 'Record demo'}
          </button>
        </div>
        {tab === 'compare' && canCompare ? (
          <Comparison takes={takes} pair={pair} setPair={setPair} />
        ) : (
          <div className="work-grid">
            <section className="panel monitor" aria-label="Simulation and playback">
              <div className="panel-head camera-heading">
                <h2>
                  <i className="square" />
                  Cell monitor
                </h2>
                <div className="segments" role="group" aria-label="Camera view">
                  {cameraViews.map(({ view, label }) => (
                    <button
                      key={view}
                      disabled={recording && view !== 'cell'}
                      aria-pressed={camera === view}
                      onClick={() => setCamera(view)}
                    >
                      <Icon name="camera" size={15} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="viewport">
                <Suspense fallback={<div className="scene-error">Loading workcell…</div>}>
                  <Cell
                    path={!edit && showPath && camera === 'cell' ? take.frames : undefined}
                    navigate={viewTool === 'pan' || (recording && viewTool === 'orbit')}
                    pan={viewTool === 'pan'}
                    resetView={resetView}
                    frame={frame}
                    time={time}
                    layout={layoutShown}
                    camera={camera}
                    recording={recording}
                    editable={!recording && !playing && time === 0}
                    onOperate={operateMachine}
                    onPush={pushButton}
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
                  {
                    { cell: 'CAM 01 / CELL', wrist: 'CAM 02 / WRIST', torso: 'CAM 03 / TORSO' }[
                      camera
                    ]
                  }
                </div>
                {camera === 'wrist' && <div className="reticle" aria-hidden="true" />}
                <div className="hud bottom-right">
                  {frame.machine?.buttonDepth
                    ? 'START travel · ' + Math.round(frame.machine.buttonDepth * 1000) + ' mm'
                    : frame.machine?.onHandle
                      ? 'Handle held'
                      : frame.machine?.step === 'done'
                        ? 'Part unloaded'
                        : frame.holding
                          ? 'Part held'
                          : frame.packed
                            ? 'Part packed'
                            : frame.closed
                              ? 'Jaws closed'
                              : 'Jaws open'}
                </div>
              </div>
              {machine && (
                <MachineCycle
                  frame={frame}
                  time={time}
                  layout={layoutShown}
                  recording={recording}
                  moving={guidedMove}
                  take={edit ? undefined : take}
                  seek={seek}
                  act={operateMachine}
                  push={pushButton}
                />
              )}
              {camera === 'cell' && (
                <div className="view-tools">
                  <div className="segments" role="group" aria-label="Viewport controls">
                    {recording && (
                      <button
                        aria-pressed={viewTool === 'guide'}
                        onClick={() => setViewTool('guide')}
                      >
                        Guide tool
                      </button>
                    )}
                    <button
                      aria-pressed={viewTool === 'orbit'}
                      onClick={() => setViewTool('orbit')}
                    >
                      Orbit
                    </button>
                    <button aria-pressed={viewTool === 'pan'} onClick={() => setViewTool('pan')}>
                      Pan
                    </button>
                  </div>
                  <span className="gesture-help">
                    {viewTool === 'guide'
                      ? machine
                        ? frame.machine?.onHandle
                          ? 'Drag the handle along its rail'
                          : frame.machine?.step === 'start'
                            ? 'Drag down on START to press'
                            : 'Click the ring or drag to guide'
                        : 'Drag to guide the gripper'
                      : viewTool === 'pan'
                        ? 'Drag to pan'
                        : 'Drag empty space to orbit'}
                    <span className="mouse-help"> · Scroll to zoom</span>
                    <span className="touch-help"> · Pinch to zoom</span>
                  </span>
                  <button className="reset-view" onClick={() => setResetView((v) => v + 1)}>
                    <Icon name="rotate" size={14} />
                    Reset view
                  </button>
                </div>
              )}
              {changed && !recording ? (
                <div className="transport setup-ready">
                  <div>
                    <h3>{part.name}</h3>
                    <span>Ready to record in this layout.</span>
                  </div>
                  <button className="outline" onClick={start}>
                    <Icon name="record" size={15} />
                    Record setup
                  </button>
                  <button className="back-to-replay" onClick={() => choose(take)}>
                    Return to replay
                  </button>
                </div>
              ) : (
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
                      <i className="dot rec" />{' '}
                      {machine
                        ? 'Capturing tool, door, part, and machine cycle'
                        : 'Capturing tool pose, jaw state, and part motion'}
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
                            disabled={changed || camera !== 'cell'}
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
                        {startPress != null && (
                          <button onClick={() => seek(startPress)}>
                            <i className="event-mark" />
                            Jump to Start press
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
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
                    <p>
                      {viewTool !== 'guide'
                        ? 'Move the camera, then select Guide tool to resume steering.'
                        : live.machine?.step === 'start'
                          ? 'Align the amber fingertip over the green START button, then push down. The cycle starts at full travel.'
                          : machine
                            ? 'Click the ring to reach, then click again to interact. Drag a held handle along its rail, or use the controls beneath the cell.'
                            : 'Click or drag on the work surface to move the gripper.'}
                    </p>
                    {!machine && (
                      <div className="two-buttons">
                        <button onClick={() => aim(live.part[0], live.part[2])}>Over part</button>
                        <button onClick={() => aim(layout.bin[0], layout.bin[1])}>Over bin</button>
                      </div>
                    )}
                    <label className="range-field">
                      <span>
                        Height <output>{Math.round((live.tip[1] - pickup) * 1000)} mm</output>
                      </span>
                      <input
                        type="range"
                        min={pickup}
                        disabled={live.machine?.onHandle}
                        max={HIGH}
                        step=".001"
                        value={live.tip[1]}
                        onChange={(e) => lift(+e.target.value)}
                      />
                    </label>
                    <div className="range-ends">
                      <button
                        disabled={live.machine?.onHandle}
                        onClick={() => lift(machine ? live.part[1] : pickup)}
                      >
                        Lower to part
                      </button>
                      <button disabled={live.machine?.onHandle} onClick={() => lift(HIGH)}>
                        Lift clear
                      </button>
                    </div>
                    <label className="range-field">
                      <span>
                        Wrist angle <output>{degrees(live.yaw)}°</output>
                      </span>
                      <input
                        type="range"
                        min="-180"
                        disabled={live.machine?.onHandle}
                        max="180"
                        value={degrees(live.yaw)}
                        onChange={(e) => {
                          const f = liveRef.current
                          const yaw = (+e.target.value * Math.PI) / 180
                          const t = (performance.now() - began.current) / 1000
                          write(
                            machine
                              ? moveMachineTool(f, f.tip, yaw, layout, t)
                              : moveTool(f, f.tip, yaw, layout.partId),
                            t,
                          )
                        }}
                      />
                    </label>
                    {!machine && (
                      <>
                        <button
                          className="primary full"
                          onClick={() =>
                            write(toggleGrip(liveRef.current, layout.bin, layout.partId))
                          }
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
                                : 'Lower around the part, then close the jaws.'}
                        </p>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="library-tabs" role="group" aria-label="Recording tools">
                    <button aria-pressed={!inspecting} onClick={() => setInspecting(false)}>
                      Demonstrations{' '}
                      <span className="count">{String(takes.length).padStart(2, '0')}</span>
                    </button>
                    <button
                      aria-pressed={inspecting}
                      onClick={() => {
                        if (changed) seek(0)
                        setInspecting(true)
                      }}
                    >
                      <Icon name="sliders" size={15} />
                      Inspect take
                    </button>
                  </div>
                  {inspecting ? (
                    <Telemetry take={take} frame={frame} time={time} seek={seek} />
                  ) : (
                    <>
                      <div className="take-list">
                        {takes.map((t) => (
                          <div className="take-entry" key={t.id}>
                            <button
                              className="take-row"
                              aria-pressed={t.id === take.id}
                              onClick={() => choose(t)}
                            >
                              <Trace take={t} />
                              <span>
                                <strong>{t.name}</strong>
                                <small>
                                  {t.sample ? 'Sample' : getPart(t.layout.partId).name} ·{' '}
                                  {seconds(duration(t))}
                                </small>
                              </span>
                              <i className="radio-dot" />
                            </button>
                            {!t.sample && (
                              <button
                                className="delete-take"
                                title={'Delete ' + t.name}
                                aria-label={'Delete ' + t.name}
                                onClick={() => removeTake(t)}
                              >
                                <Icon name="trash" size={16} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      {removed && (
                        <div className="undo-row">
                          <span role="status">{removed.name} deleted.</span>
                          <button
                            onClick={() => {
                              editRecording(removed.id, removed)
                              setRemoved(null)
                            }}
                          >
                            Undo
                          </button>
                        </div>
                      )}
                      <div className="side-section setup">
                        <h3>Scene setup</h3>
                        <div
                          className="part-library"
                          role="group"
                          aria-label={machine ? 'Machine part' : 'Packing part'}
                        >
                          {PACKING_PARTS.map((item) => (
                            <button
                              key={item.id}
                              aria-pressed={item.id === part.id}
                              onClick={() => {
                                setCamera('cell')
                                changeLayout({ ...layoutShown, partId: item.id })
                              }}
                            >
                              {item.thumbnail ? (
                                <img
                                  className="part-preview"
                                  src={item.thumbnail}
                                  width="46"
                                  height="46"
                                  alt=""
                                />
                              ) : (
                                <svg
                                  className="part-preview bracket-preview"
                                  viewBox="-80 -80 160 160"
                                  aria-hidden="true"
                                >
                                  <path d={item.outline} fill="currentColor" fillRule="evenodd" />
                                </svg>
                              )}
                              {item.name}
                            </button>
                          ))}
                        </div>
                        {part.source && (
                          <div className="asset-links">
                            <a
                              className="asset-source"
                              href={part.source}
                              target="_blank"
                              rel="noreferrer"
                            >
                              USDCraft source ↗
                            </a>
                            <a
                              href="/packing-parts/NOTICE.txt"
                              className="asset-source"
                              target="_blank"
                              rel="noreferrer"
                            >
                              Mesh credits
                            </a>
                          </div>
                        )}
                        <p>
                          Drag the part or {machine ? 'output tray' : 'bin'} to reposition it before
                          recording.
                        </p>
                        <div className="two-buttons">
                          <button
                            onClick={() => {
                              setCamera('cell')
                              changeLayout({
                                ...layoutShown,
                                angle: layoutShown.angle + Math.PI / 6,
                              })
                            }}
                          >
                            <Icon name="rotate" size={15} />
                            Rotate part
                          </button>
                          <button
                            onClick={() => {
                              setCamera('cell')
                              changeLayout({ ...initialLayout, partId: part.id })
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
                        <p>
                          {canCompare
                            ? 'Align two takes on the part to inspect the difference at contact.'
                            : 'Record another take with a grasp to compare it with the reference cycle.'}
                        </p>
                        <button className="outline" onClick={goCompare} disabled={!canCompare}>
                          <Icon name="layers" size={16} />
                          Open comparison
                        </button>
                      </div>
                    </>
                  )}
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
            href={
              machine
                ? 'https://bleu-robotics.com/blog/introducing-bleu-0-1'
                : 'https://bleu-robotics.com/blog/novares-packing-1-hour-trial'
            }
            target="_blank"
            rel="noreferrer"
          >
            {machine
              ? 'Bleu Robotics’ machine-tending research ↗'
              : 'Inspired by Bleu Robotics’ packing trial ↗'}
          </a>
        </footer>
      </main>
    </div>
  )
}
