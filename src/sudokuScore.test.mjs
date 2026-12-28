import assert from 'node:assert/strict'
import test from 'node:test'
import { formatTime, loadBestScores, saveBestScore } from './sudokuScore.ts'

const storageKey = 'pocket-sudoku-best-v1'

class MemoryStorage {
  values = new Map()

  getItem(key) {
    return this.values.get(key) ?? null
  }

  setItem(key, value) {
    this.values.set(key, value)
  }
}

test('formats elapsed times as minutes and seconds, with hours for long games', () => {
  assert.equal(formatTime(0), '00:00')
  assert.equal(formatTime(65_999), '01:05')
  assert.equal(formatTime(3_661_000), '01:01:01')
  assert.equal(formatTime(-1), '00:00')
  assert.equal(formatTime(Number.NaN), '00:00')
})

test('persists independent records for each difficulty', () => {
  const storage = new MemoryStorage()
  saveBestScore('Easy', { timeMs: 120_000, attempts: 18 }, storage)
  saveBestScore('Hard', { timeMs: 240_000, attempts: 32 }, storage)

  assert.deepEqual(loadBestScores(storage), {
    Easy: { timeMs: 120_000, attempts: 18 },
    Hard: { timeMs: 240_000, attempts: 32 },
  })
})

test('keeps the faster record and its matching attempt count', () => {
  const storage = new MemoryStorage()
  saveBestScore('Medium', { timeMs: 90_000, attempts: 12 }, storage)
  saveBestScore('Medium', { timeMs: 91_000, attempts: 3 }, storage)

  assert.deepEqual(loadBestScores(storage).Medium, { timeMs: 90_000, attempts: 12 })
})

test('ignores malformed and invalid stored scores', () => {
  const storage = new MemoryStorage()
  storage.setItem(storageKey, '{invalid json')
  assert.deepEqual(loadBestScores(storage), {})

  storage.setItem(
    storageKey,
    JSON.stringify({ Easy: { timeMs: -1, attempts: 3 }, Medium: { timeMs: 40, attempts: 1.5 } }),
  )
  assert.deepEqual(loadBestScores(storage), {})
  saveBestScore('Easy', { timeMs: 30_000, attempts: 4 }, storage)
  assert.deepEqual(loadBestScores(storage), { Easy: { timeMs: 30_000, attempts: 4 } })
})

test('continues safely when storage is unavailable or throws', () => {
  const unavailable = {
    getItem() {
      throw new Error('Storage disabled')
    },
    setItem() {
      throw new Error('Storage disabled')
    },
  }
  assert.deepEqual(loadBestScores(undefined), {})
  assert.deepEqual(loadBestScores(unavailable), {})
  assert.doesNotThrow(() => saveBestScore('Easy', { timeMs: 10_000, attempts: 2 }, undefined))
  assert.doesNotThrow(() => saveBestScore('Easy', { timeMs: 10_000, attempts: 2 }, unavailable))
})