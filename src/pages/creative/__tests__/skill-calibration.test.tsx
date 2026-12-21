import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { type SkillCamera, cameraRecipe } from '@/api/creative-recipes'
import { SkillCalibration } from '../skill-calibration'
import { controls, projectMove } from '../skill-model'
import { TakeSession, createShoot } from '../shoot-store'
import type { Subject } from '../direction'

it('compares a real 16-frame proposal with a 12-frame local edit and restores the original unchanged', async () => {
  const original: SkillCamera = {
    tool: 'camera/1',
    points: [
      { at: 0, x: 500, y: 500, zoom: 112 },
      { at: 7917, x: 700, y: 600, zoom: 136 },
      { at: 10000, x: 700, y: 600, zoom: 136 },
    ],
  }
  const before = structuredClone(original)
  const store = createShoot(
    {
      id: 'a',
      number: 1,
      clip: { id: 'a' },
      name: 'Shot',
      start: 0,
      length: 72,
      size: [1280, 720],
      locked: false,
    } as Subject,
    0,
    [],
  )
  const select = vi.fn(),
    update = vi.fn()
  function Editor() {
    const [draft, set] = useState(original)
    return (
      <TakeSession store={store}>
        <SkillCalibration
          camera={draft}
          original={original}
          select={select}
          update={(next) => {
            update(next)
            set(next)
          }}
        />
      </TakeSession>
    )
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(<Editor />))
    async function click(name: string) {
      const button = Array.from(host.querySelectorAll('button')).find(
        (el) =>
          el.getAttribute('aria-label') === name || el.textContent === name,
      )
      expect(button?.disabled, name).toBe(false)
      await act(async () => button?.click())
    }
    expect(
      host.querySelectorAll('fieldset[aria-label="运镜停稳"] button'),
    ).toHaveLength(3)
    await click('0.5 秒')
    expect(select).toHaveBeenLastCalledWith(1)
    expect(host.querySelector('button[aria-pressed=true]')?.textContent).toBe(
      '0.5 秒',
    )
    await click('全程对准终点 · 70% · 60%')
    expect(select).toHaveBeenLastCalledWith(0)
    const applied = cameraRecipe.parse(update.mock.lastCall?.[0])
    expect(applied.hold).toEqual({ edge: 'end', frames: 12 })
    const moves = (c: SkillCamera) =>
      projectMove(c, controls(), store.getState().range).keys
    expect(moves(original).map((p) => p.at)).toEqual([0, 56, 71])
    expect(moves(applied).map((p) => p.at)).toEqual([0, 60, 71])
    expect(moves(applied).every((p) => p.x === 700 && p.y === 600)).toBe(true)
    expect(host.querySelector('.sk-aligned')).not.toBeNull()
    await click('还原 AI 提案')
    expect(update).toHaveBeenLastCalledWith(before)
    expect(original).toEqual(before)
    expect(host.querySelector('.sk-aligned')).toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
