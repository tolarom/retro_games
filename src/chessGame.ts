import { Chess } from 'chess.js'

export type ChessPromotion = 'q' | 'r' | 'b' | 'n'
export type ChessMove = { from: string; to: string; promotion?: ChessPromotion }

export function createChessGame(moves: ChessMove[] = []) {
  const chess = new Chess()
  for (const move of moves) chess.move(move)
  return chess
}

export function getChessResult(chess: Chess) {
  if (!chess.isGameOver()) return null
  if (chess.isCheckmate()) return `${chess.turn() === 'w' ? 'Black' : 'White'} wins by checkmate.`
  if (chess.isStalemate()) return 'Draw by stalemate.'
  if (chess.isThreefoldRepetition()) return 'Draw by threefold repetition.'
  if (chess.isInsufficientMaterial()) return 'Draw by insufficient material.'
  return 'Draw by the fifty-move rule.'
}