export type RekSide = 'X' | 'O'
export type RekPiece = { side: RekSide; king: boolean }
export type RekCell = RekPiece | null
export type RekMove = { from: number; to: number }
export type RekMoveResult = {
  board: RekCell[]
  turn: RekSide
  winner: RekSide | null
  called: boolean
  forfeited: boolean
  captured: number[]
}

const boardSize = 8
const directions = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const
const captureAxes = [
  [1, 0],
  [0, 1],
] as const

function indexAt(x: number, y: number) {
  return y * boardSize + x
}

function position(index: number) {
  return { x: index % boardSize, y: Math.floor(index / boardSize) }
}

function inside(x: number, y: number) {
  return x >= 0 && x < boardSize && y >= 0 && y < boardSize
}

function opposite(side: RekSide): RekSide {
  return side === 'X' ? 'O' : 'X'
}

export function createRekBoard(): RekCell[] {
  const board: RekCell[] = Array(boardSize * boardSize).fill(null)
  for (let x = 0; x < boardSize; x++) {
    board[indexAt(x, 2)] = { side: 'X', king: false }
    board[indexAt(x, 5)] = { side: 'O', king: false }
    if (x < 7) board[indexAt(x, 0)] = { side: 'X', king: false }
    if (x > 0) board[indexAt(x, 7)] = { side: 'O', king: false }
  }
  board[indexAt(7, 1)] = { side: 'X', king: true }
  board[indexAt(0, 6)] = { side: 'O', king: true }
  return board
}

export function getRekWinner(board: RekCell[]): RekSide | null {
  const hasKing = (side: RekSide) => board.some((piece) => piece?.side === side && piece.king)
  if (!hasKing('X')) return hasKing('O') ? 'O' : null
  if (!hasKing('O')) return 'X'
  return null
}

function applyMove(board: RekCell[], side: RekSide, from: number, to: number, minRek: boolean) {
  const movedPiece = board[from]
  if (!movedPiece || movedPiece.side !== side || board[to]) return null
  const start = position(from)
  const end = position(to)
  if (start.x !== end.x && start.y !== end.y) return null

  const dx = Math.sign(end.x - start.x)
  const dy = Math.sign(end.y - start.y)
  let x = start.x + dx
  let y = start.y + dy
  while (x !== end.x || y !== end.y) {
    if (board[indexAt(x, y)]) return null
    x += dx
    y += dy
  }

  const next = [...board]
  next[from] = null
  next[to] = movedPiece
  const enemy = opposite(side)
  const captured = new Set<number>()

  for (const [dx, dy] of captureAxes) {
    const nearX = end.x - dx
    const nearY = end.y - dy
    const farX = end.x + dx
    const farY = end.y + dy
    if (
      inside(nearX, nearY) &&
      inside(farX, farY) &&
      next[indexAt(nearX, nearY)]?.side === enemy &&
      next[indexAt(farX, farY)]?.side === enemy
    ) {
      captured.add(indexAt(nearX, nearY))
      captured.add(indexAt(farX, farY))
    }
  }
  for (const index of captured) next[index] = null

  if (minRek) return { board: next, captured: [...captured] }

  const visited = new Set<number>()
  for (let index = 0; index < next.length; index++) {
    if (next[index]?.side !== enemy || visited.has(index)) continue
    const group: number[] = []
    const pending = [index]
    let hasEscape = false
    visited.add(index)
    while (pending.length) {
      const current = pending.pop()!
      group.push(current)
      const { x, y } = position(current)
      for (const [stepX, stepY] of directions) {
        const nextX = x + stepX
        const nextY = y + stepY
        if (!inside(nextX, nextY)) continue
        const neighbor = indexAt(nextX, nextY)
        if (next[neighbor] === null) {
          hasEscape = true
        } else if (next[neighbor]?.side === enemy && !visited.has(neighbor)) {
          visited.add(neighbor)
          pending.push(neighbor)
        }
      }
    }
    if (!hasEscape) for (const member of group) captured.add(member)
  }
  for (const index of captured) next[index] = null
  return { board: next, captured: [...captured] }
}

export function getRekLegalMoves(
  board: RekCell[],
  side: RekSide,
  minRek = false,
  capturesOnly = false,
): RekMove[] {
  if (getRekWinner(board)) return []
  const moves: RekMove[] = []
  for (let from = 0; from < board.length; from++) {
    if (board[from]?.side !== side || (minRek && board[from]?.king)) continue
    const { x, y } = position(from)
    for (const [dx, dy] of directions) {
      let nextX = x + dx
      let nextY = y + dy
      while (inside(nextX, nextY)) {
        const to = indexAt(nextX, nextY)
        if (board[to]) break
        if (!capturesOnly || applyMove(board, side, from, to, minRek)?.captured.length)
          moves.push({ from, to })
        nextX += dx
        nextY += dy
      }
    }
  }
  return moves
}

export function playRekMove(
  board: RekCell[],
  turn: RekSide,
  from: number,
  to: number,
  minRek = false,
  called = false,
): RekMoveResult | null {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    from >= board.length ||
    to < 0 ||
    to >= board.length ||
    !getRekLegalMoves(board, turn, minRek).some((move) => move.from === from && move.to === to)
  )
    return null
  const result = applyMove(board, turn, from, to, minRek)
  if (!result) return null
  if (minRek && called && !result.captured.length)
    return { board, turn, captured: [], winner: opposite(turn), forfeited: true, called: false }
  return {
    ...result,
    forfeited: false,
    called: minRek && getRekLegalMoves(result.board, opposite(turn), true, true).length > 0,
    turn: opposite(turn),
    winner: getRekWinner(result.board),
  }
}
