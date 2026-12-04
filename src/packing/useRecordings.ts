import { useEffect, useRef, useState } from 'react'
import { machineSteps, type MachineState, type Take } from './model'
import { BUTTON_TRAVEL } from './machine'

const key = 'packing-cell.takes.v1'
const vec = (v: unknown, n: number) =>
  Array.isArray(v) && v.length === n && v.every(Number.isFinite)
function validMachine(state: MachineState | undefined, t: number) {
  return (
    state &&
    machineSteps.includes(state.step) &&
    Number.isFinite(state.door) &&
    state.door >= 0 &&
    state.door <= 1 &&
    typeof state.onHandle === 'boolean' &&
    (state.buttonDepth === undefined ||
      (Number.isFinite(state.buttonDepth) &&
        state.buttonDepth >= 0 &&
        state.buttonDepth <= BUTTON_TRAVEL)) &&
    (state.startedAt === null ||
      (Number.isFinite(state.startedAt) && state.startedAt >= 0 && state.startedAt <= t))
  )
}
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
        (t.layout.scene === undefined ||
          t.layout.scene === 'packing' ||
          t.layout.scene === 'machine') &&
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
            (t.layout.scene === 'machine' ? validMachine(f.machine, f.t) : !f.machine) &&
            [f.closed, f.holding, f.packed].every((v) => typeof v === 'boolean'),
        ),
    )
  } catch {
    return []
  }
}

// Each operation updates one take. Re-read inside the lock so other tabs' edits survive.
function applyEdits(stored: Take[], edits: Map<string, Take | null>) {
  const additions = Array.from(edits.values())
    .reverse()
    .filter((t): t is Take => t !== null)
  return [...additions, ...stored.filter((t) => !edits.has(t.id))]
}

export function useRecordings() {
  const [mine, setMine] = useState(readTakes)
  const [storageNote, setStorageNote] = useState('')
  const pending = useRef(new Map<string, Take | null>())
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === key || event.key === null) setMine(applyEdits(readTakes(), pending.current))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function editRecording(id: string, take: Take | null) {
    pending.current.delete(id)
    pending.current.set(id, take)
    setMine((previous) => applyEdits(previous, new Map([[id, take]])))
    const flush = () => {
      if (!pending.current.size) return
      const next = applyEdits(readTakes(), pending.current)
      localStorage.setItem(key, JSON.stringify(next))
      pending.current.clear()
      setMine(next)
      setStorageNote('')
    }
    const warn = () =>
      setStorageNote('Browser storage is unavailable. Changes are kept in this tab for now.')
    try {
      if (navigator.locks) void navigator.locks.request(key, flush).catch(warn)
      else flush()
    } catch {
      warn()
    }
  }
  return { mine, editRecording, storageNote }
}
