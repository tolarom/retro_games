import assert from 'node:assert/strict'
import test from 'node:test'
import { panGomokuView } from './gomokuViewport.ts'

test('pointer jitter remains a click and does not move the board window', () => {
  const origin = { x: -7, y: -7 }
  const result = panGomokuView(origin, 3, 4, 20, 20)
  assert.equal(result.dragged, false)
  assert.equal(result.origin, origin)
})

test('a deliberate drag pans horizontally and vertically and suppresses its click', () => {
  const result = panGomokuView({ x: -7, y: -7 }, 45, -60, 15, 20)
  assert.equal(result.dragged, true)
  assert.deepEqual(result.origin, { x: -10, y: -4 })
})

test('keyboard-sized pan steps move one coordinate at a time', () => {
  const result = panGomokuView({ x: -7, y: -7 }, -6, 0, 6, 6)
  assert.equal(result.dragged, true)
  assert.deepEqual(result.origin, { x: -6, y: -7 })
})

test('panning does not exceed safe coordinate bounds', () => {
  const result = panGomokuView(
    { x: Number.MAX_SAFE_INTEGER - 14, y: Number.MIN_SAFE_INTEGER },
    -100,
    100,
    1,
    1,
  )
  assert.deepEqual(result.origin, {
    x: Number.MAX_SAFE_INTEGER - 14,
    y: Number.MIN_SAFE_INTEGER,
  })
})