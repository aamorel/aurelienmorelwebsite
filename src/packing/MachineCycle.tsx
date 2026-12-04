import { useMemo } from 'react'
import {
  BUTTON_TRAVEL,
  machineCommand,
  machineInstructions,
  machineStep,
  phaseOf,
  pushFraction,
  RUN_SECONDS,
} from './machine'
import type { Frame, Layout, Take } from './model'
import { Icon } from './marks'

const phases = ['Load', 'Run', 'Unload'] as const
export default function MachineCycle({
  frame,
  time,
  layout,
  recording,
  moving,
  take,
  seek,
  act,
  push,
}: {
  frame: Frame
  time: number
  layout: Layout
  recording: boolean
  moving: boolean
  take?: Take
  seek: (time: number) => void
  act: () => void
  push: (fraction: number) => void
}) {
  const starts = useMemo(() => {
    const times = new Map<string, number>()
    for (const f of take?.frames ?? []) {
      const state = f.machine!
      const phase = phaseOf(machineStep(f, f.t))
      if (
        state.startedAt !== null &&
        f.t >= state.startedAt + RUN_SECONDS &&
        !times.has('Unload')
      ) {
        times.set('Unload', state.startedAt + RUN_SECONDS)
      }
      if (!times.has(phase)) times.set(phase, f.t)
    }
    return times
  }, [take])
  const step = machineStep(frame, time)
  const phase = phaseOf(step)
  const command = recording && machineCommand(frame, layout, time)
  const readyToPush = step === 'start' && command && command.atContact && !moving
  const remaining =
    step === 'running' ? Math.max(0, frame.machine!.startedAt! + RUN_SECONDS - time) : 0
  return (
    <section className="machine-cycle" aria-label="Machine cycle">
      <div className="machine-phases" aria-label="Cycle phases">
        {phases.map((p, index) => {
          const label = (
            <>
              <span className="phase-number" aria-hidden="true">
                {index + 1}
              </span>
              {p}
            </>
          )
          return take ? (
            <button
              key={p}
              aria-label={'Jump to ' + p.toLowerCase()}
              aria-current={p === phase ? 'step' : undefined}
              disabled={!starts.has(p)}
              onClick={() => seek(starts.get(p)!)}
              title={'Jump to ' + p.toLowerCase()}
            >
              {label}
            </button>
          ) : (
            <span key={p} aria-current={p === phase ? 'step' : undefined}>
              {label}
            </span>
          )
        })}
      </div>
      <div className="machine-prompt">
        <strong role="status">
          {readyToPush ? 'Drag down on START, or slide to push.' : machineInstructions[step]}
        </strong>
        {step === 'running' && (
          <span className="cycle-clock">
            <Icon name="clock" size={16} />
            {remaining.toFixed(1)} s
          </span>
        )}
        {readyToPush ? (
          <label className="push-control">
            <span>Fingertip push</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={Math.round(pushFraction(frame) * 100)}
              aria-label="Fingertip push"
              onChange={(e) => push(Number(e.target.value) / 100)}
            />
            <output>
              {Math.round((frame.machine!.buttonDepth ?? 0) * 1000)} / {BUTTON_TRAVEL * 1000} mm
            </output>
          </label>
        ) : (
          command && (
            <button className="outline machine-action" disabled={moving} onClick={act}>
              <Icon
                name={frame.machine!.onHandle ? 'slide' : command.atContact ? 'grip' : 'pointer'}
                size={15}
              />
              {moving ? 'Moving…' : command.label}
            </button>
          )
        )}
      </div>
    </section>
  )
}
