import assert from 'node:assert/strict'
import test from 'node:test'
import { roomApi } from './rooms.ts'

const hostKey = '1'.repeat(48)
const guestKey = '2'.repeat(48)

function request(path, method, key, headers = {}) {
  let status
  let body
  const req = {
    url: `/api/tic-tac-toe/${path}`,
    method,
    headers: {
      authorization: `Bearer ${key}`,
      host: 'localhost:4173',
      'x-page-presence': key,
      ...headers,
    },
  }
  let responseHeaders
  const res = {
    writeHead(code, headers) {
      status = code
      responseHeaders = headers
    },
    end(value) {
      body = value ? JSON.parse(value) : undefined
    },
  }
  roomApi(req, res, () => assert.fail('Unexpected request path'))
  return { status, body, headers: responseHeaders }
}

test('room API supports configured cross-origin browser requests', () => {
  const previousOrigin = process.env.ROOM_ALLOWED_ORIGIN
  process.env.ROOM_ALLOWED_ORIGIN = 'https://arcade.example'
  try {
    const preflight = request('create', 'OPTIONS', hostKey, { origin: 'https://arcade.example' })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers['Access-Control-Allow-Origin'], 'https://arcade.example')
    assert.match(preflight.headers['Access-Control-Allow-Headers'], /Authorization/)

    const blocked = request('create', 'POST', hostKey, { origin: 'https://other.example' })
    assert.equal(blocked.status, 403)
  } finally {
    if (previousOrigin === undefined) delete process.env.ROOM_ALLOWED_ORIGIN
    else process.env.ROOM_ALLOWED_ORIGIN = previousOrigin
  }
})

function createRoom(game, extraHeaders = {}) {
  const headers = { ...(game ? { 'x-game-type': game } : {}), ...extraHeaders }
  const { status, body } = request('create', 'POST', hostKey, headers)
  assert.equal(status, 201)
  return body.id
}

function joinBoth(room, hostPresence = hostKey, guestPresence = guestKey) {
  const host = request(`${room}/join`, 'POST', hostKey, { 'x-page-presence': hostPresence })
  const guest = request(`${room}/join`, 'POST', guestKey, { 'x-page-presence': guestPresence })
  assert.equal(host.status, 200)
  assert.equal(guest.status, 200)
  return { host: host.body, guest: guest.body }
}

function choose(room, key, mark, version) {
  return request(`${room}/choose`, 'POST', key, {
    'x-player-mark': mark,
    'x-round-version': String(version),
  })
}

function makeMove(room, key, cell, version) {
  return request(`${room}/move`, 'POST', key, {
    'x-cell': String(cell),
    'x-round-version': String(version),
  })
}

function makeGomokuMove(room, key, x, y, version) {
  return request(`${room}/move`, 'POST', key, {
    'x-gomoku-x': String(x),
    'x-gomoku-y': String(y),
    'x-round-version': String(version),
  })
}

function makeChessMove(room, key, from, to, version, promotion) {
  return request(`${room}/chess-move`, 'POST', key, {
    'x-round-version': String(version),
    'x-chess-from': from,
    'x-chess-to': to,
    ...(promotion ? { 'x-chess-promotion': promotion } : {}),
  })
}

function leave(room, key) {
  return request(`${room}/leave`, 'POST', key)
}

function pageExit(room, key, presence = key) {
  return request(`${room}/page-exit`, 'POST', key, { 'x-page-presence': presence })
}

test('Rek rooms initialize the board, enforce turns, and preserve the forced-capture setting', () => {
  const room = createRoom('rek', { 'x-rek-forced-capture': 'true' })
  const { host, guest } = joinBoth(room)
  assert.equal(guest.game, 'rek')
  assert.equal(guest.rekBoard.length, 64)
  assert.equal(guest.rekBoard.filter((cell) => cell?.side === 'X').length, 16)
  assert.equal(guest.rekForcedCapture, true)
  assert.equal(guest.rekMoves, 0)

  const hostChoice = choose(room, hostKey, 'X', guest.version)
  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  assert.equal(guestChoice.status, 200)

  const wrongTurn = request(`${room}/rek-move`, 'POST', guestKey, {
    'x-round-version': String(guestChoice.body.version),
    'x-rek-from': '16',
    'x-rek-to': '24',
  })
  assert.equal(wrongTurn.status, 409)

  const wrongMoveType = request(`${room}/move`, 'POST', hostKey, {
    'x-round-version': String(guestChoice.body.version),
    'x-cell': '16',
  })
  assert.equal(wrongMoveType.status, 400)
  const firstMove = request(`${room}/rek-move`, 'POST', hostKey, {
    'x-round-version': String(guestChoice.body.version),
    'x-rek-from': '16',
    'x-rek-to': '24',
  })
  assert.equal(firstMove.status, 200)
  assert.equal(firstMove.body.rekBoard[16], null)
  assert.deepEqual(firstMove.body.rekBoard[24], { side: 'X', king: false })
  assert.equal(firstMove.body.rekMoves, 1)

  const changeSide = choose(room, hostKey, 'O', firstMove.body.version)
  assert.equal(changeSide.status, 409)

  const restarted = request(`${room}/restart`, 'POST', hostKey, {
    'x-round-version': String(firstMove.body.version),
  })
  assert.equal(restarted.status, 200)
  assert.equal(restarted.body.rekForcedCapture, true)
  assert.equal(restarted.body.rekMoves, 0)
  assert.deepEqual(restarted.body.rekBoard, guest.rekBoard)
  assert.equal(restarted.body.marksReady, false)
})

test('room creation only accepts Rek variant settings for Rek rooms', () => {
  const invalidVariant = request('create', 'POST', hostKey, {
    'x-game-type': 'chess',
    'x-rek-forced-capture': 'true',
  })
  assert.equal(invalidVariant.status, 400)
  const invalidValue = request('create', 'POST', hostKey, {
    'x-game-type': 'rek',
    'x-rek-forced-capture': 'yes',
  })
  assert.equal(invalidValue.status, 400)
})

test('players join before choosing distinct marks', () => {
  const room = createRoom()
  const { host, guest } = joinBoth(room)

  assert.equal(host.you, null)
  assert.equal(host.ready, false)
  assert.equal(guest.you, null)
  assert.equal(guest.ready, true)
  assert.deepEqual(host.marks, { host: null, guest: null })

  const refreshedHost = request(`${room}/join`, 'POST', hostKey)
  assert.equal(refreshedHost.body.you, null)
  assert.equal(refreshedHost.body.version, guest.version)

  const hostChoice = choose(room, hostKey, 'X', guest.version)
  assert.equal(hostChoice.status, 200)
  assert.equal(hostChoice.body.you, 'X')
  assert.equal(hostChoice.body.marksReady, false)

  const conflict = choose(room, guestKey, 'X', hostChoice.body.version)
  assert.equal(conflict.status, 409)

  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  assert.equal(guestChoice.status, 200)
  assert.equal(guestChoice.body.you, 'O')
  assert.equal(guestChoice.body.marksReady, true)

  const refreshedAfterChoice = request(`${room}/join`, 'POST', hostKey)
  assert.equal(refreshedAfterChoice.body.you, 'X')
  assert.equal(refreshedAfterChoice.body.marksReady, true)
})

test('moves wait for marks and restarting lets players choose again', () => {
  const room = createRoom()
  joinBoth(room)

  const unassignedMove = request(`${room}/move`, 'POST', hostKey, {
    'x-round-version': '1',
    'x-cell': '0',
  })
  assert.equal(unassignedMove.status, 409)

  const firstHostChoice = choose(room, hostKey, 'X', 1)
  const firstGuestChoice = choose(room, guestKey, 'O', firstHostChoice.body.version)
  const moved = request(`${room}/move`, 'POST', hostKey, {
    'x-round-version': String(firstGuestChoice.body.version),
    'x-cell': '0',
  })
  assert.equal(moved.status, 200)

  const restarted = request(`${room}/restart`, 'POST', guestKey, {
    'x-round-version': String(moved.body.version),
  })
  assert.equal(restarted.status, 200)
  assert.equal(restarted.body.marksReady, false)
  assert.deepEqual(restarted.body.marks, { host: null, guest: null })
  assert.deepEqual(restarted.body.board, Array(9).fill(null))

  const secondGuestChoice = choose(room, guestKey, 'X', restarted.body.version)
  const secondHostChoice = choose(room, hostKey, 'O', secondGuestChoice.body.version)
  assert.equal(secondHostChoice.status, 200)
  assert.equal(secondHostChoice.body.marksReady, true)
  assert.equal(secondHostChoice.body.you, 'O')
})

test('guest departure ends the round and lets the host replace the guest', () => {
  const room = createRoom()
  const { host, guest } = joinBoth(room)
  const hostChoice = choose(room, hostKey, 'X', guest.version)
  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  const moved = request(`${room}/move`, 'POST', hostKey, {
    'x-round-version': String(guestChoice.body.version),
    'x-cell': '0',
  })

  const departed = leave(room, guestKey)
  assert.equal(departed.status, 200)
  const ended = request(`${room}/state`, 'GET', hostKey)
  assert.equal(ended.body.ready, false)
  assert.equal(ended.body.marksReady, false)
  assert.equal(ended.body.guestDepartures, 1)
  assert.deepEqual(ended.body.board, Array(9).fill(null))

  const replacementJoin = request(`${room}/join`, 'POST', '3'.repeat(48))
  assert.equal(replacementJoin.status, 200)
  const staleMove = request(`${room}/move`, 'POST', guestKey, {
    'x-round-version': String(moved.body.version),
    'x-cell': '1',
  })
  assert.equal(staleMove.status, 403)
  const replacementStaleMove = request(`${room}/move`, 'POST', '3'.repeat(48), {
    'x-round-version': String(moved.body.version),
    'x-cell': '1',
  })
  assert.equal(replacementStaleMove.status, 409)
  const replacementChoice = choose(room, '3'.repeat(48), 'O', replacementJoin.body.version)
  assert.equal(replacementChoice.status, 200)
})

test('host departure closes the room for the guest and is reported to an invitee who joins late', () => {
  const room = createRoom()
  joinBoth(room)

  const denied = leave(room, '3'.repeat(48))
  assert.equal(denied.status, 403)

  const departed = leave(room, hostKey)
  assert.equal(departed.status, 200)
  const guestState = request(`${room}/state`, 'GET', guestKey)
  assert.equal(guestState.status, 200)
  assert.equal(guestState.body.hostLeft, true)
  const blockedMove = request(`${room}/move`, 'POST', guestKey, {
    'x-round-version': String(guestState.body.version),
    'x-cell': '0',
  })
  assert.equal(blockedMove.status, 410)

  const lateRoom = createRoom()
  assert.equal(leave(lateRoom, hostKey).status, 200)
  const lateJoin = request(`${lateRoom}/join`, 'POST', guestKey)
  assert.equal(lateJoin.status, 410)
  assert.equal(lateJoin.body.hostLeft, true)
})

test('heartbeat expiry ends a guest round while an in-grace refresh keeps the seat', () => {
  const originalNow = Date.now
  let now = originalNow()
  Date.now = () => now
  try {
    const room = createRoom()
    const { guest } = joinBoth(room)

    now += 60_000
    const refreshed = request(`${room}/join`, 'POST', guestKey)
    assert.equal(refreshed.status, 200)
    assert.equal(refreshed.body.version, guest.version)
    request(`${room}/state`, 'GET', hostKey)

    now += 4 * 60_000
    const activeHost = request(`${room}/state`, 'GET', hostKey)
    assert.equal(activeHost.body.ready, true)

    now += 2 * 60_000
    const keptAliveHost = request(`${room}/state`, 'GET', hostKey)
    assert.equal(keptAliveHost.body.ready, false)
    assert.equal(keptAliveHost.body.guestDepartures, 1)

    const hostTimeoutRoom = createRoom()
    joinBoth(hostTimeoutRoom)
    now += 4 * 60_000
    request(`${hostTimeoutRoom}/state`, 'GET', guestKey)
    now += 2 * 60_000
    const hostTimedOut = request(`${hostTimeoutRoom}/state`, 'GET', guestKey)
    assert.equal(hostTimedOut.status, 200)
    assert.equal(hostTimedOut.body.hostLeft, true)
    assert.equal(hostTimedOut.body.ready, true)

    const bothInactiveRoom = createRoom()
    joinBoth(bothInactiveRoom)
    now += 6 * 60_000
    const returningGuest = request(`${bothInactiveRoom}/state`, 'GET', guestKey)
    assert.equal(returningGuest.status, 200)
    assert.equal(returningGuest.body.hostLeft, true)
    assert.equal(returningGuest.body.ready, true)
  } finally {
    Date.now = originalNow
  }
})

test('a guest page exit waits for refresh and ignores a delayed exit from the old page', () => {
  const originalNow = Date.now
  let now = originalNow()
  Date.now = () => now
  try {
    const room = createRoom()
    const exitingPage = '3'.repeat(48)
    const refreshedPage = '4'.repeat(48)
    joinBoth(room, hostKey, exitingPage)

    assert.equal(pageExit(room, guestKey, exitingPage).status, 200)

    now += 1_000
    const refreshed = request(`${room}/join`, 'POST', guestKey, {
      'x-page-presence': refreshedPage,
    })
    assert.equal(refreshed.status, 200)
    assert.equal(refreshed.body.ready, true)

    now += 10_000
    const delayedExit = request(`${room}/page-exit`, 'POST', guestKey, {
      'x-page-presence': exitingPage,
    })
    assert.equal(delayedExit.status, 200)
    assert.equal(delayedExit.body.stale, true)

    const hostState = request(`${room}/state`, 'GET', hostKey)
    assert.equal(hostState.body.ready, true)
    assert.equal(hostState.body.guestDepartures, 0)
  } finally {
    Date.now = originalNow
  }
})

test('page-exit grace expires both seats, authorizes exits, and allows a replacement guest', () => {
  const originalNow = Date.now
  let now = originalNow()
  Date.now = () => now
  try {
    const guestExitRoom = createRoom()
    joinBoth(guestExitRoom)
    assert.equal(pageExit(guestExitRoom, '3'.repeat(48)).status, 403)
    assert.equal(
      request(`${guestExitRoom}/page-exit`, 'POST', undefined).status,
      401,
    )
    assert.equal(pageExit(guestExitRoom, guestKey).status, 200)

    now += 10_000
    const hostState = request(`${guestExitRoom}/state`, 'GET', hostKey)
    assert.equal(hostState.body.ready, false)
    assert.equal(hostState.body.guestDepartures, 1)

    const replacementKey = '5'.repeat(48)
    const replacement = request(`${guestExitRoom}/join`, 'POST', replacementKey)
    assert.equal(replacement.status, 200)
    assert.equal(replacement.body.ready, true)
    assert.equal(pageExit(guestExitRoom, guestKey).status, 403)

    const hostExitRoom = createRoom()
    joinBoth(hostExitRoom)
    assert.equal(pageExit(hostExitRoom, hostKey).status, 200)
    now += 10_000
    const guestState = request(`${hostExitRoom}/state`, 'GET', guestKey)
    assert.equal(guestState.body.hostLeft, true)
    assert.equal(guestState.body.ready, true)
  } finally {
    Date.now = originalNow
  }
})

test('Connect Four rooms use gravity, reject full columns, and block moves after a win', () => {
  const room = createRoom('connect-four')
  const { host, guest } = joinBoth(room)
  assert.equal(host.game, 'connect-four')
  assert.equal(host.columns, 7)
  assert.equal(host.rows, 6)
  assert.equal(host.board.length, 42)

  const hostChoice = choose(room, hostKey, 'X', guest.version)
  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  let version = guestChoice.body.version
  for (const [key, column] of [
    [hostKey, 0],
    [guestKey, 6],
    [hostKey, 1],
    [guestKey, 6],
    [hostKey, 2],
    [guestKey, 5],
    [hostKey, 3],
  ]) {
    const result = makeMove(room, key, column, version)
    assert.equal(result.status, 200)
    version = result.body.version
  }
  const won = request(`${room}/state`, 'GET', guestKey)
  assert.deepEqual(won.body.board.slice(35, 39), ['X', 'X', 'X', 'X'])
  assert.equal(makeMove(room, guestKey, 4, won.body.version).status, 409)
})

test('Connect Four detects diagonal wins and rejects a full column', () => {
  const room = createRoom('connect-four')
  const { guest } = joinBoth(room)
  const hostChoice = choose(room, hostKey, 'X', guest.version)
  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  let version = guestChoice.body.version
  for (const [key, column] of [
    [hostKey, 0],
    [guestKey, 1],
    [hostKey, 1],
    [guestKey, 2],
    [hostKey, 3],
    [guestKey, 2],
    [hostKey, 2],
    [guestKey, 3],
    [hostKey, 4],
    [guestKey, 3],
    [hostKey, 3],
  ]) {
    const result = makeMove(room, key, column, version)
    assert.equal(result.status, 200)
    version = result.body.version
  }
  const won = request(`${room}/state`, 'GET', guestKey)
  assert.deepEqual(
    [won.body.board[35], won.body.board[29], won.body.board[23], won.body.board[17]],
    ['X', 'X', 'X', 'X'],
  )
  assert.equal(makeMove(room, guestKey, 3, won.body.version).status, 409)

  const fullRoom = createRoom('connect-four')
  const fullSeats = joinBoth(fullRoom)
  const fullHostChoice = choose(fullRoom, hostKey, 'X', fullSeats.guest.version)
  const fullGuestChoice = choose(fullRoom, guestKey, 'O', fullHostChoice.body.version)
  version = fullGuestChoice.body.version
  for (const key of [hostKey, guestKey, hostKey, guestKey, hostKey, guestKey]) {
    const result = makeMove(fullRoom, key, 0, version)
    assert.equal(result.status, 200)
    version = result.body.version
  }
  assert.equal(makeMove(fullRoom, hostKey, 0, version).status, 409)
})

test('Gomoku rooms accept safe signed coordinates without a finite board or draw', () => {
  const room = createRoom('gomoku')
  const { host, guest } = joinBoth(room)
  assert.equal(host.game, 'gomoku')
  assert.equal(host.columns, 15)
  assert.equal(host.rows, 15)
  assert.deepEqual(host.board, [])
  assert.deepEqual(host.gomokuMoves, [])

  const hostChoice = choose(room, hostKey, 'X', guest.version)
  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  assert.equal(makeGomokuMove(room, guestKey, 0, 0, guestChoice.body.version).status, 409)
  assert.equal(
    request(`${room}/move`, 'POST', hostKey, {
      'x-round-version': String(guestChoice.body.version),
    }).status,
    409,
  )
  assert.equal(makeGomokuMove(room, hostKey, 0.5, 0, guestChoice.body.version).status, 409)
  assert.equal(
    makeGomokuMove(room, hostKey, Number.MAX_SAFE_INTEGER + 1, 0, guestChoice.body.version).status,
    409,
  )

  let version = guestChoice.body.version
  const first = makeGomokuMove(room, hostKey, -1200, 900, version)
  assert.equal(first.status, 200)
  version = first.body.version
  assert.equal(makeGomokuMove(room, guestKey, -1200, 900, version).status, 409)
  assert.equal(makeGomokuMove(room, guestKey, 100000, -100000, version - 1).status, 409)
  const second = makeGomokuMove(room, guestKey, 100000, -100000, version)
  assert.equal(second.status, 200)
  const current = request(`${room}/state`, 'GET', hostKey)
  assert.deepEqual(current.body.board, [])
  assert.deepEqual(current.body.gomokuMoves, [
    { x: -1200, y: 900, mark: 'X' },
    { x: 100000, y: -100000, mark: 'O' },
  ])
  assert.equal(current.body.turn, 'X')
  assert.equal(makeGomokuMove(room, hostKey, 200000, 200000, current.body.version).status, 200)
})

test('Gomoku detects five across former board edges in all directions', () => {
  const lines = [
    Array.from({ length: 5 }, (_, step) => ({ x: 12 + step, y: -3 })),
    Array.from({ length: 5 }, (_, step) => ({ x: 22, y: 12 + step })),
    Array.from({ length: 5 }, (_, step) => ({ x: 12 + step, y: 12 + step })),
    Array.from({ length: 5 }, (_, step) => ({ x: 12 + step, y: 16 - step })),
    Array.from({ length: 5 }, (_, step) => ({ x: -18 + step, y: -4 })),
  ]

  for (const [lineIndex, line] of lines.entries()) {
    const room = createRoom('gomoku')
    const { guest } = joinBoth(room)
    const hostChoice = choose(room, hostKey, 'X', guest.version)
    const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
    let version = guestChoice.body.version
    for (const [step, { x, y }] of line.entries()) {
      const placed = makeGomokuMove(room, hostKey, x, y, version)
      assert.equal(placed.status, 200)
      version = placed.body.version
      if (step < line.length - 1) {
        const reply = makeGomokuMove(room, guestKey, 1000 + lineIndex * 10 + step, 1000, version)
        assert.equal(reply.status, 200)
        version = reply.body.version
      }
    }
    const won = request(`${room}/state`, 'GET', guestKey)
    assert.equal(won.body.gomokuMoves.filter(({ mark }) => mark === 'X').length, 5)
    assert.equal(makeGomokuMove(room, guestKey, 0, 0, won.body.version).status, 409)
  }
})

test('Gomoku refresh, rematch, and guest departure preserve room lifecycle without board limits', () => {
  const room = createRoom('gomoku')
  const { guest } = joinBoth(room)
  const hostChoice = choose(room, hostKey, 'X', guest.version)
  const guestChoice = choose(room, guestKey, 'O', hostChoice.body.version)
  const placed = makeGomokuMove(room, hostKey, 700, -800, guestChoice.body.version)
  assert.equal(placed.status, 200)
  const refreshed = request(`${room}/join`, 'POST', hostKey)
  assert.deepEqual(refreshed.body.gomokuMoves, [{ x: 700, y: -800, mark: 'X' }])

  const restarted = request(`${room}/restart`, 'POST', hostKey, {
    'x-round-version': String(refreshed.body.version),
  })
  assert.equal(restarted.status, 200)
  assert.deepEqual(restarted.body.gomokuMoves, [])
  assert.deepEqual(restarted.body.board, [])
  assert.equal(restarted.body.marksReady, false)

  const newHostChoice = choose(room, hostKey, 'O', restarted.body.version)
  const newGuestChoice = choose(room, guestKey, 'X', newHostChoice.body.version)
  assert.equal(newGuestChoice.status, 200)
  assert.equal(makeGomokuMove(room, guestKey, -900, 1200, newGuestChoice.body.version).status, 200)
  leave(room, guestKey)
  const afterDeparture = request(`${room}/state`, 'GET', hostKey)
  assert.equal(afterDeparture.body.ready, false)
  assert.deepEqual(afterDeparture.body.gomokuMoves, [])
  assert.deepEqual(afterDeparture.body.board, [])
  const replacement = request(`${room}/join`, 'POST', '3'.repeat(48))
  assert.equal(replacement.status, 200)
  assert.equal(replacement.body.marksReady, false)
})

test('unknown online game types are rejected', () => {
  const invalid = request('create', 'POST', hostKey, { 'x-game-type': 'not-a-game' })
  assert.equal(invalid.status, 400)
})

test('Chess rooms validate turns and legal moves, detect checkmate, and reset history', () => {
  const room = createRoom('chess')
  const { host, guest } = joinBoth(room)
  assert.equal(host.game, 'chess')
  assert.equal(host.columns, 8)
  assert.equal(host.rows, 8)
  assert.deepEqual(host.chessMoves, [])
  const white = choose(room, hostKey, 'X', guest.version)
  const black = choose(room, guestKey, 'O', white.body.version)
  assert.equal(black.body.marksReady, true)
  assert.equal(makeChessMove(room, guestKey, 'e7', 'e5', black.body.version).status, 409)
  assert.equal(makeChessMove(room, hostKey, 'e2', 'e5', black.body.version).status, 409)
  assert.equal(makeMove(room, hostKey, 12, black.body.version).status, 400)

  const firstWhiteMove = makeChessMove(room, hostKey, 'f2', 'f3', black.body.version)
  assert.equal(firstWhiteMove.status, 200)
  assert.equal(makeChessMove(room, guestKey, 'e7', 'e5', black.body.version).status, 409)
  let version = firstWhiteMove.body.version
  for (const [key, from, to] of [
    [guestKey, 'e7', 'e5'],
    [hostKey, 'g2', 'g4'],
    [guestKey, 'd8', 'h4'],
  ]) {
    const result = makeChessMove(room, key, from, to, version)
    assert.equal(result.status, 200)
    version = result.body.version
  }
  const ended = request(`${room}/state`, 'GET', guestKey)
  assert.equal(ended.body.chessMoves.length, 4)
  assert.equal(ended.body.turn, 'X')
  assert.equal(makeChessMove(room, hostKey, 'e2', 'e4', ended.body.version).status, 409)

  const restarted = request(`${room}/restart`, 'POST', hostKey, {
    'x-round-version': String(ended.body.version),
  })
  assert.equal(restarted.status, 200)
  assert.deepEqual(restarted.body.chessMoves, [])
  assert.equal(restarted.body.marksReady, false)
  leave(room, guestKey)
  const afterDeparture = request(`${room}/state`, 'GET', hostKey)
  assert.equal(afterDeparture.body.ready, false)
  assert.deepEqual(afterDeparture.body.chessMoves, [])
})

test('Chess rooms validate promotion choice and preserve repetition history', () => {
  const room = createRoom('chess')
  const { guest } = joinBoth(room)
  let version = choose(room, hostKey, 'X', guest.version).body.version
  version = choose(room, guestKey, 'O', version).body.version
  const sequence = [
    [hostKey, 'b2', 'b4'],
    [guestKey, 'a7', 'a6'],
    [hostKey, 'b4', 'b5'],
    [guestKey, 'h7', 'h5'],
    [hostKey, 'b5', 'a6'],
    [guestKey, 'h5', 'h4'],
    [hostKey, 'a6', 'a7'],
    [guestKey, 'g8', 'f6'],
  ]
  for (const [key, from, to] of sequence) {
    const result = makeChessMove(room, key, from, to, version)
    assert.equal(result.status, 200, `could not play ${from}-${to}`)
    version = result.body.version
  }
  assert.equal(makeChessMove(room, hostKey, 'a7', 'b8', version).status, 409)
  const promoted = makeChessMove(room, hostKey, 'a7', 'b8', version, 'n')
  assert.equal(promoted.status, 200)
  assert.deepEqual(promoted.body.chessMoves.at(-1), { from: 'a7', to: 'b8', promotion: 'n' })

  const repetitionRoom = createRoom('chess')
  const repetitionSeats = joinBoth(repetitionRoom)
  let repetitionVersion = choose(repetitionRoom, hostKey, 'X', repetitionSeats.guest.version).body.version
  repetitionVersion = choose(repetitionRoom, guestKey, 'O', repetitionVersion).body.version
  for (let cycle = 0; cycle < 2; cycle++) {
    for (const [key, from, to] of [
      [hostKey, 'g1', 'f3'],
      [guestKey, 'g8', 'f6'],
      [hostKey, 'f3', 'g1'],
      [guestKey, 'f6', 'g8'],
    ]) {
      const result = makeChessMove(repetitionRoom, key, from, to, repetitionVersion)
      assert.equal(result.status, 200)
      repetitionVersion = result.body.version
    }
  }
  const repetition = request(`${repetitionRoom}/state`, 'GET', hostKey)
  assert.equal(repetition.body.chessMoves.length, 8)
  assert.equal(makeChessMove(repetitionRoom, hostKey, 'e2', 'e4', repetition.body.version).status, 409)
})