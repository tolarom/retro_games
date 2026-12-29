import { computed, onUnmounted, ref } from 'vue'
import type { ChessMove } from './chessGame'
import type { GomokuMove } from './gridGame'
import type { RekCell } from './rekGame'
type Mark = 'X' | 'O'
export type OnlineGame = 'tic-tac-toe' | 'connect-four' | 'gomoku' | 'chess' | 'rek'
const roomApiBase = (import.meta.env.VITE_ROOM_API_URL || '').replace(/\/+$/, '')
function roomApiUrl(path: string) {
  return `${roomApiBase}/api/tic-tac-toe/${path}`
}
export type RoomState = {
  game: OnlineGame
  columns: number
  rows: number
  winLength: number
  role: 'host' | 'guest'
  board: (Mark | null)[]
  gomokuMoves: GomokuMove[]
  chessMoves: ChessMove[]
  rekBoard: RekCell[]
  rekForcedCapture: boolean
  rekCalled: boolean
  rekForfeitWinner: 'X' | 'O' | null
  rekMoves: number
  turn: Mark
  version: number
  ready: boolean
  guestDepartures: number
  hostLeft: boolean
  marksReady: boolean
  marks: { host: Mark | null; guest: Mark | null }
  you: Mark | null
}
function newPagePresence() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}
export function useTicRoom(
  apply: (state: RoomState) => void,
  gameType: OnlineGame = 'tic-tac-toe',
) {
  const room = ref(new URL(location.href).searchParams.get('room') || '')
  const state = ref<RoomState>()
  const busy = ref(false),
    error = ref(''),
    copied = ref(false)
  const hostLeft = ref(false)
  let auth = '',
    shareHost = '',
    closed = false,
    presence = newPagePresence(),
    pageExitSent = false
  let timer: ReturnType<typeof setTimeout>
  const invite = computed(() => {
    const url = new URL(location.href)
    url.searchParams.set('room', room.value)
    if (gameType === 'tic-tac-toe') url.searchParams.delete('game')
    else url.searchParams.set('game', gameType)
    if (shareHost && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
      url.host = shareHost
    return url.href
  })
  const aborter = new AbortController()
  async function request(path: string, post: boolean, extra: Record<string, string> = {}) {
    const res = await fetch(roomApiUrl(path), {
      method: post ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + auth, 'X-Page-Presence': presence, ...extra },
      signal: aborter.signal,
      cache: 'no-store',
    })
    if (!res.headers.get('content-type')?.includes('application/json'))
      throw Error('Online rooms require the Pocket Arcade game server.')
    const data = await res.json()
    if (!res.ok) {
      const failure = Object.assign(new Error(data.error || 'Cannot reach this room.'), {
        hostLeft: !!data.hostLeft,
        sessionReplaced: !!data.sessionReplaced,
      })
      throw failure
    }
    return data
  }
  function update(data: RoomState) {
    if (closed || (state.value && data.version < state.value.version)) return
    if (data.game !== gameType) {
      error.value = 'This invite belongs to a different game. Open the matching invite link.'
      closed = true
      aborter.abort()
      clearTimeout(timer)
      return
    }
    state.value = data
    apply(data)
    if (data.hostLeft) {
      hostLeft.value = true
      closed = true
      aborter.abort()
      clearTimeout(timer)
      clearSavedSession()
    }
  }
  function clearSavedSession() {
    if (!room.value) return
    try {
      sessionStorage.removeItem('arcade-room:' + room.value)
    } catch {}
  }
  function issue(e: unknown) {
    if (closed) return
    if (e instanceof Error && 'hostLeft' in e && e.hostLeft) {
      hostLeft.value = true
      closed = true
      aborter.abort()
      clearTimeout(timer)
      clearSavedSession()
      return
    }
    if (e instanceof Error && 'sessionReplaced' in e && e.sessionReplaced) {
      error.value = 'This game is active in another page. Reopen the invite to reconnect.'
      closed = true
      aborter.abort()
      clearTimeout(timer)
      return
    }
    error.value = e instanceof Error ? e.message : 'Connection lost.'
  }
  async function poll() {
    if (closed) return
    try {
      update(await request(room.value, false))
      if (!busy.value) error.value = ''
    } catch (e) {
      issue(e)
    }
    if (!closed) timer = setTimeout(poll, 900)
  }
  async function connect(create: boolean, extraHeaders: Record<string, string> = {}) {
    if (busy.value) return
    busy.value = true
    error.value = ''
    try {
      if (!auth)
        auth = newPagePresence()
      if (create) {
        const data = await request('create', true, { 'X-Game-Type': gameType, ...extraHeaders })
        if (closed) return
        shareHost = data.shareHost || ''
        room.value = data.id
        const url = new URL(location.href)
        url.searchParams.set('room', room.value)
        if (gameType === 'tic-tac-toe') url.searchParams.delete('game')
        else url.searchParams.set('game', gameType)
        history.replaceState(history.state, '', url)
      }
      const data = await request(room.value + '/join', true)
      if (closed) return
      update(data)
      try {
        sessionStorage.setItem('arcade-room:' + room.value, JSON.stringify({ auth, shareHost }))
      } catch {}
      timer = setTimeout(poll, 600)
    } catch (e) {
      issue(e)
    } finally {
      busy.value = false
    }
  }
  async function action(command: 'move' | 'restart', move?: number | { x: number; y: number }) {
    if (!state.value || busy.value) return
    busy.value = true
    error.value = ''
    try {
      update(
        await request(room.value + '/' + command, true, {
          'X-Round-Version': String(state.value.version),
          ...(typeof move === 'number' ? { 'X-Cell': String(move) } : {}),
          ...(typeof move === 'object' && move
            ? { 'X-Gomoku-X': String(move.x), 'X-Gomoku-Y': String(move.y) }
            : {}),
        }),
      )
    } catch (e) {
      issue(e)
    } finally {
      busy.value = false
    }
  }
  async function chooseMark(mark: Mark) {
    if (!state.value?.ready || busy.value) return
    busy.value = true
    error.value = ''
    try {
      update(
        await request(room.value + '/choose', true, {
          'X-Round-Version': String(state.value.version),
          'X-Player-Mark': mark,
        }),
      )
    } catch (e) {
      issue(e)
    } finally {
      busy.value = false
    }
  }
  async function chessMove(move: ChessMove) {
    if (!state.value || busy.value) return
    busy.value = true
    error.value = ''
    try {
      update(
        await request(room.value + '/chess-move', true, {
          'X-Round-Version': String(state.value.version),
          'X-Chess-From': move.from,
          'X-Chess-To': move.to,
          ...(move.promotion ? { 'X-Chess-Promotion': move.promotion } : {}),
        }),
      )
    } catch (e) {
      issue(e)
    } finally {
      busy.value = false
    }
  }
  async function rekMove(from: number, to: number) {
    if (!state.value || busy.value) return
    busy.value = true
    error.value = ''
    try {
      update(
        await request(room.value + '/rek-move', true, {
          'X-Round-Version': String(state.value.version),
          'X-Rek-From': String(from),
          'X-Rek-To': String(to),
        }),
      )
    } catch (e) {
      issue(e)
    } finally {
      busy.value = false
    }
  }
  if (room.value) {
    try {
      const saved = JSON.parse(sessionStorage.getItem('arcade-room:' + room.value) || 'null')
      if (saved?.auth) {
        auth = saved.auth
        shareHost = saved.shareHost || ''
        void connect(false)
      }
    } catch {}
  }
  async function copy(input: HTMLInputElement | null) {
    copied.value = false
    try {
      await navigator.clipboard.writeText(invite.value)
      copied.value = true
    } catch {
      input?.focus()
      input?.select()
      try {
        copied.value = document.execCommand('copy')
      } catch {}
    }
  }
  function leave() {
    closed = true
    aborter.abort()
    clearTimeout(timer)
    clearSavedSession()
    if (room.value && auth && !hostLeft.value) {
      void fetch(roomApiUrl(room.value + '/leave'), {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + auth, 'X-Page-Presence': presence },
        keepalive: true,
      }).catch(() => {})
    }
  }
  function handlePageHide() {
    if (!room.value || !auth || hostLeft.value || closed || pageExitSent) return
    pageExitSent = true
    void fetch(roomApiUrl(room.value + '/page-exit'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + auth, 'X-Page-Presence': presence },
      keepalive: true,
      cache: 'no-store',
    }).catch(() => {})
  }
  function restorePage() {
    if (!room.value || !auth || closed) return
    if (busy.value) {
      setTimeout(restorePage, 100)
      return
    }
    presence = newPagePresence()
    pageExitSent = false
    clearTimeout(timer)
    void connect(false)
  }
  function handlePageShow(event: PageTransitionEvent) {
    if (event.persisted) restorePage()
  }
  window.addEventListener('pagehide', handlePageHide)
  window.addEventListener('pageshow', handlePageShow)
  onUnmounted(() => {
    closed = true
    aborter.abort()
    clearTimeout(timer)
    window.removeEventListener('pagehide', handlePageHide)
    window.removeEventListener('pageshow', handlePageShow)
  })
  return {
    room,
    state,
    busy,
    error,
    copied,
    hostLeft,
    invite,
    connect,
    action,
    chooseMark,
    chessMove,
    rekMove,
    copy,
    leave,
  }
}
