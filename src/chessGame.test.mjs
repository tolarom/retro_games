import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { createChessGame, getChessResult } from './chessGame.ts'

test('chess game supports ordinary moves, turns, and illegal-move rejection', () => {
  const chess = createChessGame()
  assert.equal(chess.turn(), 'w')
  chess.move({ from: 'e2', to: 'e4' })
  assert.equal(chess.turn(), 'b')
  assert.throws(() => chess.move({ from: 'e7', to: 'e4' }))
  assert.equal(createChessGame([{ from: 'e2', to: 'e4' }]).fen(), chess.fen())
})

test('chess rules include castling and en passant', () => {
  const castle = createChessGame([
    { from: 'e2', to: 'e4' },
    { from: 'e7', to: 'e5' },
    { from: 'g1', to: 'f3' },
    { from: 'b8', to: 'c6' },
    { from: 'f1', to: 'c4' },
    { from: 'g8', to: 'f6' },
    { from: 'e1', to: 'g1' },
  ])
  assert.equal(castle.get('f1')?.type, 'r')
  assert.equal(castle.get('g1')?.type, 'k')

  const enPassant = createChessGame([
    { from: 'e2', to: 'e4' },
    { from: 'a7', to: 'a6' },
    { from: 'e4', to: 'e5' },
    { from: 'd7', to: 'd5' },
    { from: 'e5', to: 'd6' },
  ])
  assert.equal(enPassant.get('d5'), undefined)
  assert.equal(enPassant.get('d6')?.color, 'w')
})

test('chess supports promotion, checkmate, draws, and rematch reset', () => {
  const promotion = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1')
  promotion.move({ from: 'a7', to: 'a8', promotion: 'n' })
  assert.equal(promotion.get('a8')?.type, 'n')

  const mate = createChessGame([
    { from: 'f2', to: 'f3' },
    { from: 'e7', to: 'e5' },
    { from: 'g2', to: 'g4' },
    { from: 'd8', to: 'h4' },
  ])
  assert.equal(getChessResult(mate), 'Black wins by checkmate.')
  const repetition = createChessGame([
    { from: 'g1', to: 'f3' },
    { from: 'g8', to: 'f6' },
    { from: 'f3', to: 'g1' },
    { from: 'f6', to: 'g8' },
    { from: 'g1', to: 'f3' },
    { from: 'g8', to: 'f6' },
    { from: 'f3', to: 'g1' },
    { from: 'f6', to: 'g8' },
  ])
  assert.equal(getChessResult(repetition), 'Draw by threefold repetition.')
  assert.equal(getChessResult(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), 'Draw by stalemate.')
  assert.equal(getChessResult(createChessGame()), null)
  assert.equal(createChessGame().history().length, 0)
})