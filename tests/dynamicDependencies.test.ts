import type { Atom } from 'jotai'
import { atom, createStore } from 'jotai'
import { atomEffect } from 'jotai-effect'
import { expect, it, vi } from 'vitest'
import { createScope } from 'jotai-scope'
import type { INTERNAL_Store as Store } from '../src/jotai-compat'
import { K, INTERNAL_getBuildingBlocks as getBuildingBlocks } from '../src/jotai-compat'

function createAtoms() {
  const base = atom(1)
  const intermediates: Atom<number>[] = []
  const derived = atom((get) => {
    const intermediate = atom((get) => get(base))
    intermediates.push(intermediate)
    return get(intermediate) > 10 ? 'big' : 'small'
  })
  const eagerWrite = atom(null, (get, set) => {
    set(base, 2)
    expect(get(derived)).toBe('small')
  })
  const run = vi.fn()
  const cleanup = vi.fn()
  const effectAtom = atomEffect((get) => {
    run(get(derived))
    return cleanup
  })
  return { base, intermediates, derived, eagerWrite, run, cleanup, effectAtom }
}

function exercise(store: Store, atoms: ReturnType<typeof createAtoms>, writeElsewhere = () => {}) {
  const { base, intermediates, derived, eagerWrite, run, cleanup, effectAtom } = atoms
  const mountedMap = getBuildingBlocks(store)[K.mountedMap]
  const snapshot = () => ({
    runs: run.mock.calls.map(([value]) => value),
    cleanups: cleanup.mock.calls.length,
    mountedIntermediates: intermediates.filter((i) => mountedMap.get(i) !== undefined).length,
    latestIntermediateMounted: mountedMap.get(intermediates.at(-1)!) !== undefined,
    baseMounted: mountedMap.get(base) !== undefined,
  })
  const trace = []
  let unsub = store.sub(effectAtom, () => {})
  trace.push(snapshot())
  store.set(eagerWrite)
  trace.push(snapshot())
  store.set(base, 20)
  trace.push({ derived: store.get(derived), ...snapshot() })
  writeElsewhere()
  trace.push({ derived: store.get(derived), ...snapshot() })
  unsub()
  trace.push(snapshot())
  unsub = store.sub(effectAtom, () => {})
  trace.push(snapshot())
  store.set(base, 1)
  trace.push({ derived: store.get(derived), ...snapshot() })
  unsub()
  trace.push(snapshot())
  return trace
}

it('keeps scoped dynamic dependencies and effects consistent with an unscoped store across eager reads and remounts', () => {
  const scoped = createAtoms()
  const s0 = createStore()
  const s1 = createScope({ atoms: [scoped.base], parentStore: s0, name: 's1' })
  const actual = exercise(s1, scoped, () => {
    s0.set(scoped.base, 100)
    s0.set(scoped.base, 0)
  })
  const expected = exercise(createStore(), createAtoms())
  expect(actual[0]).toEqual({
    runs: ['small'],
    cleanups: 0,
    mountedIntermediates: 1,
    latestIntermediateMounted: true,
    baseMounted: true,
  })
  expect(actual).toEqual(expected)
  expect(s0.get(scoped.derived)).toBe('small')
})
