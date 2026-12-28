export type GridGame = 'connect-four'
export type GridMark = 'X' | 'O'
export type GridCell = GridMark | null
export type GomokuMove = { x: number; y: number; mark: GridMark }

type GridConfig = { columns: number; rows: number; winLength: number }

const configs: Record<GridGame, GridConfig> = {
  'connect-four': { columns: 7, rows: 6, winLength: 4 },
}

const gomokuWinLength = 5
const gomokuDirections = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const

export function getGomokuWinner(moves: GomokuMove[]): GridMark | null {
  const stones = new Map(moves.map(({ x, y, mark }) => [`${x},${y}`, mark]))
  for (const { x, y, mark } of moves) {
    for (const [dx, dy] of gomokuDirections) {
      let matches = 1
      for (let step = 1; step < gomokuWinLength; step++) {
        const nextX = x + step * dx
        const nextY = y + step * dy
        if (
          !Number.isSafeInteger(nextX) ||
          !Number.isSafeInteger(nextY) ||
          stones.get(`${nextX},${nextY}`) !== mark
        )
          break
        matches++
      }
      if (matches === gomokuWinLength) return mark
    }
  }
  return null
}

export function playGomokuMove(
  moves: GomokuMove[],
  mark: GridMark,
  x: number,
  y: number,
): { moves: GomokuMove[]; turn: GridMark; winner: GridMark | null } | null {
  if (
    (mark !== 'X' && mark !== 'O') ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    moves.some((move) => move.x === x && move.y === y) ||
    getGomokuWinner(moves)
  )
    return null

  const nextMoves = [...moves, { x, y, mark }]
  return {
    moves: nextMoves,
    turn: mark === 'X' ? 'O' : 'X',
    winner: getGomokuWinner(nextMoves),
  }
}

export type GridMoveResult = {
  board: GridCell[]
  turn: GridMark
  winner: GridMark | null
  draw: boolean
}

export function createGridBoard(game: GridGame): GridCell[] {
  const { columns, rows } = configs[game]
  return Array(columns * rows).fill(null)
}

export function getGridWinner(
  game: GridGame,
  board: GridCell[],
  targetLength = configs[game].winLength,
): GridMark | null {
  const { columns, rows } = configs[game]
  if (
    board.length !== columns * rows ||
    !Number.isInteger(targetLength) ||
    targetLength < 2
  )
    return null

  for (let index = 0; index < board.length; index++) {
    const mark = board[index]
    if (mark !== 'X' && mark !== 'O') continue
    const x = index % columns
    const y = Math.floor(index / columns)
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ] as const) {
      const endX = x + (targetLength - 1) * dx
      const endY = y + (targetLength - 1) * dy
      if (endX < 0 || endX >= columns || endY < 0 || endY >= rows) continue
      let matches = true
      for (let step = 1; step < targetLength; step++) {
        if (board[(y + step * dy) * columns + x + step * dx] !== mark) {
          matches = false
          break
        }
      }
      if (matches) return mark
    }
  }
  return null
}

export function isGridDraw(game: GridGame, board: GridCell[]): boolean {
  const { columns, rows } = configs[game]
  return (
    board.length === columns * rows &&
    !getGridWinner(game, board) &&
    board.every((cell) => cell !== null)
  )
}

export function playGridMove(
  game: GridGame,
  board: GridCell[],
  mark: GridMark,
  position: number,
): GridMoveResult | null {
  const { columns, rows } = configs[game]
  if (
    board.length !== columns * rows ||
    board.some((cell) => cell !== null && cell !== 'X' && cell !== 'O') ||
    (mark !== 'X' && mark !== 'O') ||
    !Number.isInteger(position) ||
    getGridWinner(game, board) ||
    board.every((cell) => cell !== null)
  )
    return null

  let cellIndex = position
  if (game === 'connect-four') {
    if (position < 0 || position >= columns) return null
    cellIndex = -1
    for (let row = rows - 1; row >= 0; row--) {
      const candidate = row * columns + position
      if (board[candidate] === null) {
        cellIndex = candidate
        break
      }
    }
    if (cellIndex < 0) return null
  } else if (position < 0 || position >= board.length || board[position] !== null) {
    return null
  }

  const nextBoard = [...board]
  nextBoard[cellIndex] = mark
  const winner = getGridWinner(game, nextBoard)
  const draw = !winner && nextBoard.every((cell) => cell !== null)
  return {
    board: nextBoard,
    turn: mark === 'X' ? 'O' : 'X',
    winner,
    draw,
  }
}