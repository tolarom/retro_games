import assert from 'node:assert/strict'
import test from 'node:test'
import { createRekBoard, getRekLegalMoves, getRekWinner, playRekMove } from './rekGame.ts'

const emptyBoard = () => Array(64).fill(null)
const piece = (side, king = false) => ({ side, king })

test('starts with one king and fifteen soldiers per side in the reference formation', () => {
  const board = createRekBoard()
  for (const side of ['X', 'O']) {
    assert.equal(board.filter((cell) => cell?.side === side).length, 16)
    assert.equal(board.filter((cell) => cell?.side === side && cell.king).length, 1)
  }
  assert.deepEqual(Array.from({ length: 8 }, (_, row) =>
    board.slice(row * 8, row * 8 + 8).map(cell =>
      !cell ? '.' : cell.king ? cell.side : cell.side.toLowerCase()).join('')
  ), ['xxxxxxx.', '.......X', 'xxxxxxxx', '........', '........', 'oooooooo', 'O.......', '.ooooooo'])
})

test('pieces slide orthogonally but cannot jump over occupied squares', () => {
  const board = emptyBoard()
  board[0] = piece('X', true)
  board[63] = piece('O', true)
  board[2] = piece('X')
  board[10] = piece('O')
  assert.equal(getRekLegalMoves(board, 'X').some(({ from, to }) => from === 2 && to === 18), false)
  assert.equal(getRekLegalMoves(board, 'X').some(({ from, to }) => from === 2 && to === 3), true)
})

test('moving between two opposing pieces captures both', () => {
  const board = emptyBoard()
  board[63] = piece('X', true)
  board[56] = piece('O', true)
  board[1] = piece('X')
  board[8] = piece('O')
  board[10] = piece('O')
  const move = playRekMove(board, 'X', 1, 9)
  assert.ok(move)
  assert.equal(move.board[8], null)
  assert.equal(move.board[10], null)
  assert.equal(move.board[9].side, 'X')
  assert.equal(move.turn, 'O')
})

test('sandwiching an opposing line between the moved piece and a friendly piece leaves it on the board', () => {
  const board = emptyBoard()
  board[63] = piece('X', true)
  board[56] = piece('O', true)
  board[11] = piece('X')
  board[0] = piece('X')
  board[1] = piece('O')
  board[2] = piece('O')
  const move = playRekMove(board, 'X', 11, 3)
  assert.ok(move)
  assert.equal(move.board[1].side, 'O')
  assert.equal(move.board[2].side, 'O')
  assert.equal(move.board[3].side, 'X')
})

test('removes a fully blocked connected group and wins when it contains the king', () => {
  const board = emptyBoard()
  board[63] = piece('X', true)
  board[27] = piece('O', true)
  board[28] = piece('O')
  for (const index of [19, 20, 21, 26, 29, 34, 35, 36]) board[index] = piece('X')
  board[0] = piece('X')
  const move = playRekMove(board, 'X', 0, 1)
  assert.ok(move)
  assert.equal(move.board[27], null)
  assert.equal(move.board[28], null)
  assert.equal(move.winner, 'X')
  assert.equal(getRekWinner(move.board), 'X')
  assert.equal(playRekMove(board, 'X', 0, 1, true).winner, null)
})

test('Min Rek Chanh fixes kings and forfeits a quiet move only after a call', () => {
  const board = emptyBoard()
  board[63] = piece('X', true)
  board[56] = piece('O', true)
  board[1] = piece('X')
  board[8] = piece('O')
  board[10] = piece('O')
  assert.equal(playRekMove(board, 'X', 63, 62, true), null)
  assert.equal(playRekMove(board, 'X', 1, 2, true, true).forfeited, true)
  assert.equal(playRekMove(board, 'X', 1, 2, true).forfeited, false)
  assert.deepEqual(getRekLegalMoves(board, 'X', true, true), [{ from: 1, to: 9 }])
})

test('rejects diagonal moves and play after a king has been captured', () => {
  const board = emptyBoard()
  board[0] = piece('X', true)
  board[63] = piece('O', true)
  assert.equal(playRekMove(board, 'X', 0, 9), null)
  board[63] = null
  assert.equal(getRekLegalMoves(board, 'X').length, 0)
})

test('Min Rek Chanh automatically calls available pair captures for the following turn', () => {
  const board = emptyBoard()
  board[63] = piece('X', true)
  board[56] = piece('O', true)
  board[1] = piece('X')
  board[8] = piece('O')
  board[18] = piece('O')
  const setup = playRekMove(board, 'O', 18, 10, true)
  assert.equal(setup.called, true)
  const response = playRekMove(setup.board, 'X', 1, 9, true, setup.called)
  assert.deepEqual(response.captured, [8, 10])
  assert.equal(response.forfeited, false)
  assert.equal(response.called, false)
  assert.equal(playRekMove(board, 'O', 18, 19, true).called, false)
})
