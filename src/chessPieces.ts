export type ChessPieceColor = 'w' | 'b'
export type ChessPieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p'

export const chessPieceImages: Record<ChessPieceColor, Record<ChessPieceType, string>> = {
  w: {
    k: '/chess-pieces/cburnett/wK.svg',
    q: '/chess-pieces/cburnett/wQ.svg',
    r: '/chess-pieces/cburnett/wR.svg',
    b: '/chess-pieces/cburnett/wB.svg',
    n: '/chess-pieces/cburnett/wN.svg',
    p: '/chess-pieces/cburnett/wP.svg',
  },
  b: {
    k: '/chess-pieces/cburnett/bK.svg',
    q: '/chess-pieces/cburnett/bQ.svg',
    r: '/chess-pieces/cburnett/bR.svg',
    b: '/chess-pieces/cburnett/bB.svg',
    n: '/chess-pieces/cburnett/bN.svg',
    p: '/chess-pieces/cburnett/bP.svg',
  },
}