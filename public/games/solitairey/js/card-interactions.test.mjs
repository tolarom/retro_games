import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const source = await readFile(new URL('./card-interactions.js', import.meta.url), 'utf8')
let interactions
runInNewContext(source, {
  define(_dependencies, factory) {
    interactions = factory()
  },
})

function makeEvent(card) {
  let prevented = false
  let stopped = false
  return {
    target: card ? { getData: () => card } : null,
    preventDefault() {
      prevented = true
    },
    get prevented() {
      return prevented
    },
    get stopped() {
      return stopped
    },
    stopPropagation() {
      stopped = true
    },
  }
}

test('delegates card clicks once and detaches the prior setup handler', () => {
  const registrations = []
  const container = {
    delegate(eventName, handler, selector) {
      const registration = { eventName, handler, selector, detached: false }
      registrations.push(registration)
      return {
        detach() {
          registration.detached = true
        },
      }
    },
  }
  const handler = () => {}

  interactions.bindCardClicks(container, handler)
  interactions.bindCardClicks(container, handler)

  assert.equal(registrations.length, 2)
  assert.deepEqual(registrations.map(({ eventName }) => eventName), ['click', 'click'])
  assert.equal(registrations[0].selector, '.card')
  assert.equal(registrations[0].detached, true)
  assert.equal(registrations[1].detached, false)
})

test('clicking the stock turns over cards and completes one turn', () => {
  const calls = []
  const Solitaire = {
    moves: { reverse: () => calls.push('reverse') },
    endTurn: () => calls.push('endTurn'),
  }
  const card = {
    dragging: false,
    turnOver(event) {
      calls.push('draw')
      event.stopPropagation()
    },
  }
  const event = makeEvent(card)

  interactions.click(event, Solitaire)

  assert.deepEqual(calls, ['draw', 'reverse', 'endTurn'])
  assert.equal(event.prevented, true)
  assert.equal(event.stopped, true)
  assert.equal(card.dragging, false)
})

test('clicking a face-down tableau card turns it over and completes one turn', () => {
  const calls = []
  const Solitaire = {
    moves: { reverse: () => calls.push('reverse') },
    endTurn: () => calls.push('endTurn'),
  }
  const card = {
    dragging: false,
    turnOver() {
      calls.push('faceUp')
    },
  }

  interactions.click(makeEvent(card), Solitaire)

  assert.deepEqual(calls, ['faceUp', 'reverse', 'endTurn'])
})

test('ignores a drag click and an event without a card target', () => {
  const calls = []
  const Solitaire = {
    moves: { reverse: () => calls.push('reverse') },
    endTurn: () => calls.push('endTurn'),
  }
  const draggingCard = {
    dragging: true,
    turnOver() {
      calls.push('turnOver')
    },
  }
  const dragEvent = makeEvent(draggingCard)
  const emptyEvent = makeEvent(null)

  interactions.click(dragEvent, Solitaire)
  interactions.click(emptyEvent, Solitaire)

  assert.deepEqual(calls, [])
  assert.equal(dragEvent.prevented, false)
  assert.equal(draggingCard.dragging, true)
})

test('redeals the waste and completes a turn when the empty deck is clicked', () => {
  const calls = []
  const Solitaire = {
    moves: { reverse: () => calls.push('reverse') },
    endTurn: () => calls.push('endTurn'),
  }
  const Game = { redeal: () => calls.push('redeal') }

  interactions.clickEmptyDeck(Solitaire, Game)

  assert.deepEqual(calls, ['redeal', 'reverse', 'endTurn'])
})