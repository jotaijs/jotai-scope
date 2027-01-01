import { Suspense } from 'react'
import { act, render } from '@testing-library/react'
import { atom, useAtomValue, useSetAtom } from 'jotai'
import { describe, expect, test } from 'vitest'
import { ScopeProvider } from 'jotai-scope'
import { clickButton } from '../utils'

describe('Async', () => {
  /*
    id, value(id)
    S0[]:   id0 value0(id0)
    S1[id]: id1 value0(id1)
  */
  test.each([
    ['a resolved promise', () => Promise.resolve('next')],
    ['a plain value', () => 'next'],
  ])('01. a suspended derived atom shows %s that replaces its pending promise', async (_, next) => {
    const idAtom = atom(0)
    idAtom.debugLabel = 'id'
    const valueAtom = atom((get) => (get(idAtom) === 0 ? new Promise<string>(() => {}) : next()))
    valueAtom.debugLabel = 'value'
    function Value() {
      return <div className="value">{useAtomValue(valueAtom)}</div>
    }
    function Controls() {
      const setId = useSetAtom(idAtom)
      return (
        <button className="setId" type="button" onClick={() => setId(1)}>
          set id
        </button>
      )
    }
    const { container } = await act(async () =>
      render(
        <ScopeProvider atoms={[idAtom]} name="S1">
          <Controls />
          <Suspense fallback="loading">
            <Value />
          </Suspense>
        </ScopeProvider>
      )
    )
    expect(container.textContent).toContain('loading')

    await act(async () => clickButton(container, '.setId'))
    expect(container.querySelector('.value')?.textContent).toBe('next')
  })
})
