import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createGridBoard,
  getGomokuWinner,
  getGridWinner,
  isGridDraw,
  playGomokuMove,
  playGridMove,
} from './gridGame.ts'

const configs = [{ game: 'connect-four', columns: 7, rows: 6, winLength: 4 }]

test('creates independent empty boards and starts with X on each new round', () => {
  for (const { game, columns, rows } of configs) {
    const board = createGridBoard(game)
    assert.equal(board.length, columns * rows)
    assert.ok(board.every((cell) => cell === null))
    const result = playGridMove(game, board, 'X', 0)
    assert.equal(result?.turn, 'O')
    assert.ok(board.every((cell) => cell === null))
    assert.ok(createGridBoard(game).every((cell) => cell === null))
  }
})

test('Connect Four drops to the lowest empty row and alternates turns', () => {
  const board = createGridBoard('connect-four')
  const first = playGridMove('connect-four', board, 'X', 3)
  assert.ok(first)
  assert.equal(first.board[38], 'X')
  assert.equal(first.turn, 'O')
  const second = playGridMove('connect-four', first.board, 'O', 3)
  assert.ok(second)
  assert.equal(second.board[31], 'O')
  assert.equal(second.turn, 'X')
})

test('rejects invalid, occupied, and full-column moves without mutating the board', () => {
  const connectFour = createGridBoard('connect-four')
  assert.equal(playGridMove('connect-four', connectFour, 'X', -1), null)
  assert.equal(playGridMove('connect-four', connectFour, 'X', 7), null)
  assert.equal(playGridMove('connect-four', connectFour, 'X', 1.5), null)

  for (let row = 0; row < 6; row++) connectFour[row * 7] = row % 2 ? 'O' : 'X'
  const fullColumnAttempt = playGridMove('connect-four', connectFour, 'X', 0)
  assert.equal(fullColumnAttempt, null)
  assert.ok(isGridDraw('connect-four', connectFour) === false)
  assert.ok(connectFour.every((cell, index) => (index % 7 === 0 ? cell !== null : cell === null)))

})

test('finds wins horizontally, vertically, and along both diagonals', () => {
  for (const { game, columns, winLength } of configs) {
    const directions = [
      { x: 0, y: 0, dx: 1, dy: 0 },
      { x: 0, y: 0, dx: 0, dy: 1 },
      { x: 0, y: 0, dx: 1, dy: 1 },
      { x: 0, y: winLength - 1, dx: 1, dy: -1 },
    ]
    for (const { x, y, dx, dy } of directions) {
      const board = createGridBoard(game)
      for (let step = 0; step < winLength; step++)
        board[(y + step * dy) * columns + x + step * dx] = 'X'
      assert.equal(getGridWinner(game, board), 'X', `${game} direction ${dx},${dy}`)
      assert.equal(playGridMove(game, board, 'O', 6), null)
    }
  }
})

test('detects a draw when the final legal move fills a line-free board', () => {
  for (const { game, columns, rows } of configs) {
    const board = Array.from({ length: columns * rows }, (_, index) => {
      const x = index % columns
      const y = Math.floor(index / columns)
      return (x + 2 * y) % 5 < 2 ? 'X' : 'O'
    })
    assert.equal(getGridWinner(game, board), null)
    assert.equal(isGridDraw(game, board), true)
    board[0] = null
    assert.equal(getGridWinner(game, board), null)
    assert.equal(isGridDraw(game, board), false)
    const result = playGridMove(game, board, 'X', 0)
    assert.ok(result)
    assert.equal(result.winner, null)
    assert.equal(result.draw, true)
    assert.equal(isGridDraw(game, result.board), true)
    assert.equal(playGridMove(game, result.board, 'O', 1), null)
  }
})

test('Gomoku plays at sparse coordinates beyond every edge of the old board', () => {
  const first = playGomokuMove([], 'X', -1200, 900)
  assert.ok(first)
  assert.equal(first.moves[0].x, -1200)
  assert.equal(first.moves[0].y, 900)
  const second = playGomokuMove(first.moves, 'O', 100000, -100000)
  assert.ok(second)
  assert.equal(second.turn, 'X')
  assert.equal(second.winner, null)
})

test('Gomoku validates safe integer coordinates and occupied intersections', () => {
  assert.equal(playGomokuMove([], 'X', 0.5, 0), null)
  assert.equal(playGomokuMove([], 'X', Number.MAX_SAFE_INTEGER + 1, 0), null)
  assert.equal(playGomokuMove([], 'X', 0, Number.MIN_SAFE_INTEGER - 1), null)
  const first = playGomokuMove([], 'X', -100, 100)
  assert.ok(first)
  assert.equal(playGomokuMove(first.moves, 'O', -100, 100), null)
})

test('Gomoku detects five-in-a-row across the former edges in all directions', () => {
  const lines = [
    Array.from({ length: 5 }, (_, step) => ({ x: 12 + step, y: -3 })),
    Array.from({ length: 5 }, (_, step) => ({ x: 22, y: 12 + step })),
    Array.from({ length: 5 }, (_, step) => ({ x: 12 + step, y: 12 + step })),
    Array.from({ length: 5 }, (_, step) => ({ x: 12 + step, y: 16 - step })),
    Array.from({ length: 5 }, (_, step) => ({ x: -18 + step, y: -4 })),
  ]

  for (const [lineIndex, line] of lines.entries()) {
    let moves = []
    for (const [step, { x, y }] of line.entries()) {
      const opponent = playGomokuMove(moves, 'O', 1000 + lineIndex * 100 + step * 20, 1000)
      assert.ok(opponent)
      moves = opponent.moves
      const next = playGomokuMove(moves, 'X', x, y)
      assert.ok(next)
      moves = next.moves
    }
    assert.equal(getGomokuWinner(moves), 'X', `line ${lineIndex}`)
    assert.equal(playGomokuMove(moves, 'O', 0, 0), null)
  }
})