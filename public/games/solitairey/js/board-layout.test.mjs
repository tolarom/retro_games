import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const source = await readFile(new URL('./board-layout.js', import.meta.url), 'utf8')
let layout
runInNewContext(source, {
  define(_dependencies, factory) {
    layout = factory()
  },
})

test('centers stack and card bounds and synchronizes rendered positions', () => {
  const styles = []
  const stack = (left, cards = []) => ({
    left,
    cards,
    node: { setStyle: (...args) => styles.push(args) },
  })
  const firstCard = {
    left: 110,
    width: 50,
    node: { setStyle: (...args) => styles.push(args) },
  }
  const spreadCard = {
    left: 340,
    width: 50,
    node: { setStyle: (...args) => styles.push(args) },
  }
  const stacks = [stack(100, [firstCard]), stack(250, [spreadCard])]

  assert.equal(layout.centerBoard(stacks, 500, 50), 5)
  assert.deepEqual(stacks.map(({ left }) => left), [105, 255])
  assert.equal(firstCard.left, 115)
  assert.equal(spreadCard.left, 345)
  assert.equal(styles.length, 4)
  assert.deepEqual(styles[0], ['left', '105px'])
  assert.deepEqual(styles[3], ['left', '345px'])
})

test('recalculates the center after a resized layout is supplied', () => {
  const firstLayout = [{ left: 50 }, { left: 150 }]
  assert.equal(layout.centerBoard(firstLayout, 600, 50), 175)
  assert.deepEqual(firstLayout.map(({ left }) => left), [225, 325])

  const resizedLayout = [{ left: 30 }, { left: 110 }]
  assert.equal(layout.centerBoard(resizedLayout, 300, 40), 60)
  assert.deepEqual(resizedLayout.map(({ left }) => left), [90, 170])
})

test('aligns oversized layouts to the left edge instead of clipping leading cards', () => {
  const stacks = [{ left: -20 }, { left: 180 }]

  assert.equal(layout.centerBoard(stacks, 180, 100), 20)
  assert.deepEqual(stacks.map(({ left }) => left), [0, 200])
})

test('centers empty slots and safely ignores null or missing cards', () => {
  const emptySlot = { left: 20, cards: [null] }
  const missingCards = { left: 120 }
  const stacks = [emptySlot, missingCards, { left: NaN, cards: [null] }]

  assert.equal(layout.centerBoard(stacks, 500, 100), 130)
  assert.equal(emptySlot.left, 150)
  assert.equal(missingCards.left, 250)
  assert.equal(layout.centerBoard([], 500, 100), 0)
})

test('leaves invalid container measurements and missing positions unchanged', () => {
  const stacks = [{ left: undefined, cards: [{ left: NaN }] }]

  assert.equal(layout.centerBoard(stacks, 0, 100), 0)
  assert.equal(layout.centerBoard(stacks, 500, 100), 0)
  assert.equal(stacks[0].left, undefined)
  assert.ok(Number.isNaN(stacks[0].cards[0].left))
})