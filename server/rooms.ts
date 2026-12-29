import { randomBytes } from 'node:crypto'
import { Chess } from 'chess.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import { createRekBoard, getRekWinner, playRekMove, type RekCell } from '../src/rekGame.ts'

type Mark = 'X' | 'O'
type GameType = 'tic-tac-toe' | 'connect-four' | 'gomoku' | 'chess' | 'rek'
type ChessMove = { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
type GomokuMove = { x: number; y: number; mark: Mark }
type PendingExit = { presence: string; expiresAt: number }
type Room = {
  game: GameType
  host: string
  hostPresence: string
  hostPendingExit?: PendingExit
  hostLastSeen: number
  hostLeft: boolean
  guest?: string
  guestPresence?: string
  guestPendingExit?: PendingExit
  guestLastSeen?: number
  guestDepartures: number
  hostMark?: Mark
  guestMark?: Mark
  board: (Mark | null)[]
  gomokuMoves: GomokuMove[]
  chessMoves: ChessMove[]
  rekBoard: RekCell[]
  rekForcedCapture: boolean
  rekCalled: boolean
  rekForfeitWinner: Mark | null
  rekMoves: number
  turn: Mark
  version: number
  touched: number
}
const rooms = new Map<string, Room>()
const lifetime = 2 * 60 * 60 * 1000
const presenceLifetime = 5 * 60 * 1000
const pageExitGrace = 4 * 1000
const gameRules: Record<GameType, { columns: number; rows: number; winLength: number }> = {
  'tic-tac-toe': { columns: 3, rows: 3, winLength: 3 },
  'connect-four': { columns: 7, rows: 6, winLength: 4 },
  gomoku: { columns: 15, rows: 15, winLength: 5 },
  chess: { columns: 8, rows: 8, winLength: 0 },
  rek: { columns: 8, rows: 8, winLength: 0 },
}

function chessPosition(room: Room) {
  const chess = new Chess()
  for (const move of room.chessMoves) chess.move(move as Parameters<Chess['move']>[0])
  return chess
}

function winner(room: Room) {
  if (room.game === 'gomoku') {
    const stones = new Map(room.gomokuMoves.map(({ x, y, mark }) => [`${x},${y}`, mark]))
    for (const { x, y, mark } of room.gomokuMoves) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        let matches = 1
        for (let step = 1; step < 5; step++) {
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
        if (matches === 5) return mark
      }
    }
    return null
  }
  const { columns, rows, winLength } = gameRules[room.game]
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const mark = room.board[y * columns + x]
      if (!mark) continue
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1],
      ]) {
        const endX = x + (winLength - 1) * dx
        const endY = y + (winLength - 1) * dy
        if (endX < 0 || endX >= columns || endY < 0 || endY >= rows) continue
        let matches = true
        for (let step = 1; step < winLength; step++) {
          if (room.board[(y + step * dy) * columns + x + step * dx] !== mark) {
            matches = false
            break
          }
        }
        if (matches) return mark
      }
    }
  }
  return null
}

function resetRound(room: Room) {
  room.board.fill(null)
  room.gomokuMoves = []
  room.chessMoves = []
  room.rekBoard = room.game === 'rek' ? createRekBoard() : []
  room.rekCalled = false
  room.rekForfeitWinner = null
  room.rekMoves = 0
  room.turn = 'X'
  room.hostMark = undefined
  room.guestMark = undefined
}

function endGuestRound(room: Room) {
  room.guest = undefined
  room.guestPresence = undefined
  room.guestPendingExit = undefined
  room.guestLastSeen = undefined
  resetRound(room)
  room.guestDepartures++
  room.version++
}

function closeHostRoom(room: Room) {
  if (!room.hostLeft) {
    room.hostLeft = true
    room.hostPendingExit = undefined
    room.version++
  }
}

function expirePageExits(room: Room, now: number) {
  if (
    room.hostPendingExit &&
    room.hostPendingExit.presence === room.hostPresence &&
    now >= room.hostPendingExit.expiresAt
  )
    closeHostRoom(room)
  if (
    !room.hostLeft &&
    room.guestPendingExit &&
    room.guestPendingExit.presence === room.guestPresence &&
    now >= room.guestPendingExit.expiresAt
  )
    endGuestRound(room)
}

export function roomApi(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = req.url?.split('?')[0] || ''
  if (!path.startsWith('/api/tic-tac-toe/')) return next()
  const origin = req.headers.origin
  const allowedOrigin = process.env.ROOM_ALLOWED_ORIGIN
  const corsHeaders: Record<string, string> = {}
  function send(status: number, data: unknown) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    })
    res.end(JSON.stringify(data))
  }
  if (typeof origin === 'string') {
    let allowed = origin === allowedOrigin
    try {
      allowed ||= new URL(origin).host === req.headers.host
    } catch {}
    if (!allowed) return send(403, { error: 'This web origin is not allowed.' })
    corsHeaders['Access-Control-Allow-Origin'] = origin
    corsHeaders.Vary = 'Origin'
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...corsHeaders,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':
        'Authorization, X-Page-Presence, X-Game-Type, X-Rek-Forced-Capture, X-Round-Version, X-Player-Mark, X-Cell, X-Gomoku-X, X-Gomoku-Y, X-Chess-From, X-Chess-To, X-Chess-Promotion, X-Rek-From, X-Rek-To',
      'Access-Control-Max-Age': '86400',
    })
    return res.end()
  }
  const key = req.headers.authorization?.match(/^Bearer ([0-9a-f]{48})$/)?.[1]
  const presenceHeader = req.headers['x-page-presence']
  if (
    presenceHeader !== undefined &&
    (typeof presenceHeader !== 'string' || !/^[0-9a-f]{48}$/.test(presenceHeader))
  )
    return send(400, { error: 'Invalid page session.' })
  const presence = typeof presenceHeader === 'string' ? presenceHeader : key
  const action = path.slice('/api/tic-tac-toe/'.length)
  const creating = action === 'create'
  const [id, command = 'state'] = action.split('/')
  const preview = command === 'seat'
  if (!key && !preview) return send(401, { error: 'Player session is missing.' })
  if (req.method !== ((command === 'state' || preview) && !creating ? 'GET' : 'POST'))
    return send(405, { error: 'Unsupported request.' })
  const now = Date.now()
  if (creating) {
    const requestedGame = req.headers['x-game-type']
    const game =
      requestedGame === undefined
        ? 'tic-tac-toe'
        : typeof requestedGame === 'string' && Object.hasOwn(gameRules, requestedGame)
          ? (requestedGame as GameType)
          : undefined
    if (!game) return send(400, { error: 'Unknown game type.' })
    const requestedForcedCapture = req.headers['x-rek-forced-capture']
    if (
        (requestedForcedCapture !== undefined &&
          requestedForcedCapture !== 'true' &&
          requestedForcedCapture !== 'false') ||
        (requestedForcedCapture !== undefined && game !== 'rek')
    )
        return send(400, { error: 'Invalid Rek variant setting.' })
    for (const [name, r] of rooms) if (now - r.touched > lifetime) rooms.delete(name)
    if (rooms.size >= 5000) return send(503, { error: 'Rooms are busy. Try again later.' })
    const roomId = randomBytes(16).toString('hex')
    const { columns, rows } = gameRules[game]
    rooms.set(roomId, {
      game,
      host: key!,
      hostPresence: presence!,
      hostLastSeen: now,
      hostLeft: false,
      guestDepartures: 0,
      board: game === 'gomoku' ? [] : Array(columns * rows).fill(null),
      gomokuMoves: [],
      chessMoves: [],
      rekBoard: game === 'rek' ? createRekBoard() : [],
      rekForcedCapture: requestedForcedCapture === 'true',
      rekCalled: false,
      rekForfeitWinner: null,
      rekMoves: 0,
      turn: 'X',
      version: 0,
      touched: now,
    })
    // A loopback URL cannot be opened by the second device.
    const localHost = req.headers.host?.match(/^(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/)
    const lan =
      localHost &&
      Object.entries(networkInterfaces())
        .sort(
          ([a], [b]) =>
            Number(/wi-?fi|ethernet$|^en\w+$/i.test(b)) -
            Number(/wi-?fi|ethernet$|^en\w+$/i.test(a)),
        )
        .map(([, addresses]) => addresses)
        .flat()
        .find((a) => a?.family === 'IPv4' && !a.internal)
    return send(201, { id: roomId, shareHost: lan ? lan.address + (localHost?.[1] || '') : null })
  }
  const room = rooms.get(id!)
  if (!room || now - room.touched > lifetime) {
    rooms.delete(id!)
    return send(404, { error: 'This room has closed. Ask for a new invite.' })
  }
  expirePageExits(room, now)
  if (!room.hostLeft && now - room.hostLastSeen > presenceLifetime) {
    closeHostRoom(room)
  }
  if (
    !room.hostLeft &&
    room.guest &&
    room.guestLastSeen !== undefined &&
    now - room.guestLastSeen > presenceLifetime
  )
    endGuestRound(room)
  if (preview)
    return room.guest
      ? send(403, { error: 'Both seats are taken.' })
      : send(200, { available: true })
  if (command === 'join' && room.hostLeft && key !== room.host)
    return send(410, { error: 'The host has left this game.', hostLeft: true })
  if (command === 'join' && key !== room.host && !room.guest) {
    room.guest = key
    room.guestPresence = presence
    room.guestLastSeen = now
    room.version++
  }
  const seat = key === room.host ? 'host' : key === room.guest ? 'guest' : undefined
  if (!seat)
    return send(403, { error: room.guest ? 'Both seats are taken.' : 'Join this room to play.' })
  if (command === 'join') {
    if (seat === 'host') {
      room.hostPresence = presence!
      room.hostPendingExit = undefined
    } else {
      room.guestPresence = presence
      room.guestPendingExit = undefined
    }
  } else {
    const activePresence = seat === 'host' ? room.hostPresence : room.guestPresence
    if (presence !== activePresence) {
      if (command === 'page-exit') return send(200, { left: false, stale: true })
      return send(409, { error: 'This player session was replaced.', sessionReplaced: true })
    }
  }
  room.touched = now
  if (seat === 'host') room.hostLastSeen = now
  else room.guestLastSeen = now
  if (command === 'leave') {
    if (seat === 'host') {
      closeHostRoom(room)
    } else endGuestRound(room)
    return send(200, { left: true })
  }
  if (command === 'page-exit') {
    const pending = { presence: presence!, expiresAt: now + pageExitGrace }
    if (seat === 'host') room.hostPendingExit = pending
    else room.guestPendingExit = pending
    return send(200, { left: false, pending: true })
  }
  if (room.hostLeft && command !== 'state' && command !== 'join')
    return send(410, {
      error: seat === 'guest' ? 'The host has left this game.' : 'This room is closed.',
      hostLeft: seat === 'guest',
    })
  if (
    command === 'move' ||
    command === 'chess-move' ||
    command === 'rek-move' ||
    command === 'restart' ||
    command === 'choose'
  ) {
    if (Number(req.headers['x-round-version']) !== room.version)
      return send(409, { error: 'The board changed. Try again.' })
    if (!room.guest) return send(409, { error: 'Waiting for your opponent.' })
    if (
      (command === 'chess-move' && room.game !== 'chess') ||
      (command === 'move' && (room.game === 'chess' || room.game === 'rek')) ||
      (command === 'rek-move' && room.game !== 'rek')
    )
      return send(400, { error: 'That move type does not match this game.' })
    if (command === 'choose') {
      const mark = req.headers['x-player-mark']
      if (mark !== 'X' && mark !== 'O') return send(400, { error: 'Choose X or O.' })
      const currentMark = seat === 'host' ? room.hostMark : room.guestMark
      const otherMark = seat === 'host' ? room.guestMark : room.hostMark
      if (
        (room.board.some(Boolean) ||
          room.gomokuMoves.length > 0 ||
          room.chessMoves.length > 0 ||
          room.rekMoves > 0) &&
        currentMark !== mark
      )
        return send(409, { error: 'Marks cannot be changed after a move.' })
      if (otherMark === mark) return send(409, { error: 'That mark is already taken.' })
      if (seat === 'host') room.hostMark = mark
      else room.guestMark = mark
      if (currentMark !== mark) room.version++
    } else if (command === 'restart') {
      resetRound(room)
    } else if (command === 'chess-move') {
      const you = seat === 'host' ? room.hostMark : room.guestMark
      if (!room.hostMark || !room.guestMark || !you)
        return send(409, { error: 'Both players must choose a side first.' })
      const from = req.headers['x-chess-from']
      const to = req.headers['x-chess-to']
      const rawPromotion = req.headers['x-chess-promotion']
      if (
        typeof from !== 'string' ||
        !/^[a-h][1-8]$/.test(from) ||
        typeof to !== 'string' ||
        !/^[a-h][1-8]$/.test(to) ||
        (rawPromotion !== undefined &&
          (typeof rawPromotion !== 'string' || !/^[qrbn]$/.test(rawPromotion)))
      )
        return send(400, { error: 'Choose a valid chess move.' })
      const chess = chessPosition(room)
      const move = chess.moves({ verbose: true }).find(
        (candidate) =>
          candidate.from === from &&
          candidate.to === to &&
          candidate.promotion === rawPromotion,
      )
      if (room.turn !== you || chess.isGameOver() || !move)
        return send(409, { error: 'That chess move is unavailable.' })
      chess.move(move)
      room.chessMoves.push({
        from,
        to,
        ...(move.promotion ? { promotion: move.promotion as ChessMove['promotion'] } : {}),
      })
      room.turn = chess.turn() === 'w' ? 'X' : 'O'
    } else if (command === 'rek-move') {
      const you = seat === 'host' ? room.hostMark : room.guestMark
      const rawFrom = req.headers['x-rek-from']
      const rawTo = req.headers['x-rek-to']
      const from = typeof rawFrom === 'string' && /^\d+$/.test(rawFrom) ? Number(rawFrom) : -1
      const to = typeof rawTo === 'string' && /^\d+$/.test(rawTo) ? Number(rawTo) : -1
      const move =
        room.hostMark && room.guestMark && room.turn === you && !room.rekForfeitWinner && !getRekWinner(room.rekBoard)
          ? playRekMove(room.rekBoard, room.turn, from, to, room.rekForcedCapture, room.rekCalled)
          : null
      if (!move) return send(409, { error: 'That move is unavailable.' })
      room.rekCalled = move.called
      room.rekForfeitWinner = move.forfeited ? move.winner : null
      room.rekBoard = move.board
      room.turn = move.turn
      room.rekMoves++
    } else {
      const you = seat === 'host' ? room.hostMark : room.guestMark
      if (!room.hostMark || !room.guestMark || !you)
        return send(409, { error: 'Both players must choose a mark first.' })
      if (room.game === 'gomoku') {
        const rawX = req.headers['x-gomoku-x']
        const rawY = req.headers['x-gomoku-y']
        const requestedX =
          typeof rawX === 'string' && /^-?\d+$/.test(rawX) ? Number(rawX) : Number.NaN
        const requestedY =
          typeof rawY === 'string' && /^-?\d+$/.test(rawY) ? Number(rawY) : Number.NaN
        if (
          room.turn !== you ||
          winner(room) !== null ||
          !Number.isSafeInteger(requestedX) ||
          !Number.isSafeInteger(requestedY) ||
          room.gomokuMoves.some(({ x, y }) => x === requestedX && y === requestedY)
        )
          return send(409, { error: 'That move is unavailable.' })
        room.gomokuMoves.push({ x: requestedX, y: requestedY, mark: you })
      } else {
        const { columns, rows } = gameRules[room.game]
        const rawCell = req.headers['x-cell']
        const requestedCell =
          typeof rawCell === 'string' && /^\d+$/.test(rawCell) ? Number(rawCell) : Number.NaN
        let cell = -1
        if (Number.isSafeInteger(requestedCell)) {
          if (room.game === 'connect-four' && requestedCell >= 0 && requestedCell < columns) {
            for (let y = rows - 1; y >= 0; y--) {
              const position = y * columns + requestedCell
              if (room.board[position] === null) {
                cell = position
                break
              }
            }
          } else if (requestedCell >= 0 && requestedCell < room.board.length) {
            cell = requestedCell
          }
        }
        const done = winner(room) !== null || room.board.every(Boolean)
        if (room.turn !== you || done || cell < 0 || room.board[cell] !== null)
          return send(409, { error: 'That move is unavailable.' })
        room.board[cell] = you
      }
      room.turn = you === 'X' ? 'O' : 'X'
    }
    if (command !== 'choose') room.version++
  } else if (command !== 'state' && command !== 'join')
    return send(404, { error: 'Unknown action.' })
  const you = seat === 'host' ? (room.hostMark ?? null) : (room.guestMark ?? null)
  send(200, {
    game: room.game,
    columns: gameRules[room.game].columns,
    rows: gameRules[room.game].rows,
    winLength: gameRules[room.game].winLength,
    role: seat,
    board: room.board,
    chessMoves: room.chessMoves,
    rekBoard: room.rekBoard,
    rekForcedCapture: room.rekForcedCapture,
    rekCalled: room.rekCalled,
    rekForfeitWinner: room.rekForfeitWinner,
    rekMoves: room.rekMoves,
    turn: room.turn,
    version: room.version,
    ready: !!room.guest,
    marksReady: !!room.hostMark && !!room.guestMark,
    marks: { host: room.hostMark ?? null, guest: room.guestMark ?? null },
    gomokuMoves: room.gomokuMoves,
    guestDepartures: room.guestDepartures,
    hostLeft: room.hostLeft && seat === 'guest',
    you,
  })
}
