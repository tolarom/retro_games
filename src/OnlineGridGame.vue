<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useTicRoom, type OnlineGame, type RoomState } from './useTicRoom'
import {
  createGridBoard,
  getGomokuWinner,
  getGridWinner,
  playGomokuMove,
  playGridMove,
  type GomokuMove,
  type GridCell,
  type GridMark,
} from './gridGame'
import { panGomokuView } from './gomokuViewport'

const props = defineProps<{ game: Extract<OnlineGame, 'connect-four' | 'gomoku'> }>()
const emit = defineEmits<{ close: [message?: string] }>()
const marks: GridMark[] = ['X', 'O']
const resultDialog = ref<HTMLDialogElement>()
const title = computed(() => (props.game === 'connect-four' ? 'Connect Four' : 'Gomoku'))
const defaultColumns = props.game === 'connect-four' ? 7 : 15
const defaultRows = props.game === 'connect-four' ? 6 : 15
const gomokuViewSize = 15
const cells = ref<GridCell[]>(props.game === 'connect-four' ? createGridBoard('connect-four') : [])
const gomokuMoves = ref<GomokuMove[]>([])
const gomokuOrigin = ref({ x: -7, y: -7 })
const gomokuFrame = ref<HTMLDivElement | null>(null)
const isPanning = ref(false)
const turn = ref<GridMark>('X')
const opponentLeft = ref(false)
const inviteInput = ref<HTMLInputElement | null>(null)
let lastGuestDepartures = 0
const columns = computed(() => state.value?.columns ?? defaultColumns)
const rows = computed(() => state.value?.rows ?? defaultRows)
const winLength = computed(() => state.value?.winLength ?? (props.game === 'connect-four' ? 4 : 5))
const gomokuStones = computed(
  () => new Map(gomokuMoves.value.map(({ x, y, mark }) => [`${x},${y}`, mark])),
)
const gomokuTiles = computed(() =>
  Array.from({ length: gomokuViewSize * gomokuViewSize }, (_, index) => {
    const x = gomokuOrigin.value.x + (index % gomokuViewSize)
    const y = gomokuOrigin.value.y + Math.floor(index / gomokuViewSize)
    return { x, y, mark: gomokuStones.value.get(`${x},${y}`) ?? null }
  }),
)
const winningMark = computed(() =>
  props.game === 'gomoku'
    ? getGomokuWinner(gomokuMoves.value)
    : getGridWinner('connect-four', cells.value, winLength.value),
)
const finished = computed(
  () => Boolean(winningMark.value) || (props.game === 'connect-four' && cells.value.every(Boolean)),
)
const hasMoves = computed(() =>
  props.game === 'gomoku' ? gomokuMoves.value.length > 0 : cells.value.some(Boolean),
)
const result = computed(() => (winningMark.value ? `${winningMark.value} wins!` : 'Draw!'))
const {
  room,
  state,
  busy,
  error,
  hostLeft,
  copied,
  invite,
  connect,
  action,
  chooseMark,
  copy,
  leave: leaveRoom,
} = useTicRoom((data: RoomState) => {
  if (data.guestDepartures > lastGuestDepartures) opponentLeft.value = true
  lastGuestDepartures = data.guestDepartures
  const wasFinished = finished.value
  const previousGomokuMoves = gomokuMoves.value
  cells.value = [...data.board]
  gomokuMoves.value = [...(data.gomokuMoves ?? [])]
  if (props.game === 'gomoku') {
    if (gomokuMoves.value.length === 0 && previousGomokuMoves.length > 0) {
      gomokuOrigin.value = { x: -7, y: -7 }
    } else if (gomokuMoves.value.length > previousGomokuMoves.length) {
      const lastMove = gomokuMoves.value[gomokuMoves.value.length - 1]
      if (
        lastMove &&
        (lastMove.x < gomokuOrigin.value.x ||
          lastMove.x >= gomokuOrigin.value.x + gomokuViewSize ||
          lastMove.y < gomokuOrigin.value.y ||
          lastMove.y >= gomokuOrigin.value.y + gomokuViewSize)
      ) {
        gomokuOrigin.value = {
          x: lastMove.x - Math.floor(gomokuViewSize / 2),
          y: lastMove.y - Math.floor(gomokuViewSize / 2),
        }
      }
    }
  }
  turn.value = data.turn
  if (finished.value && !wasFinished) resultDialog.value?.showModal()
  if (!finished.value) resultDialog.value?.close()
}, props.game)

const mode = ref<'local' | 'online' | null>(room.value ? 'online' : null)
const localStarted = ref(false)
const canMove = computed(
  () =>
    mode.value === 'local'
      ? !finished.value
      : mode.value === 'online' &&
        !busy.value &&
        !finished.value &&
        state.value?.ready === true &&
        state.value.marksReady &&
        state.value.you === turn.value,
)
const turnMessage = computed(() => {
  if (mode.value === 'local') return finished.value ? result.value : `Local play — ${turn.value} to play`
  if (finished.value && state.value?.ready) return result.value
  if (!mode.value) return 'Choose a game mode to begin.'
  if (!state.value) return room.value ? 'Join the room to play.' : 'Create a room and invite a friend.'
  if (!state.value.ready)
    return state.value.role === 'host' ? 'Waiting for an opponent…' : 'Waiting for the host…'
  if (!state.value.marksReady) return 'Both players must choose X or O to start.'
  return state.value.you === turn.value ? `Your turn (${turn.value})` : `Waiting for ${turn.value}…`
})

function closeGame() {
  leaveRoom()
  emit('close')
}

function handleEscape(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('dialog[open]')) return
  closeGame()
}

function resetBoard() {
  cells.value = props.game === 'connect-four' ? createGridBoard('connect-four') : []
  gomokuMoves.value = []
  gomokuOrigin.value = { x: -7, y: -7 }
  turn.value = 'X'
}

function startLocal() {
  mode.value = 'local'
  localStarted.value = true
  resetBoard()
  opponentLeft.value = false
}

function returnToModes() {
  if (room.value) return
  resultDialog.value?.close()
  resetBoard()
  localStarted.value = false
  mode.value = null
}

function startSelectedMode() {
  if (mode.value === 'local') startLocal()
  else if (mode.value === 'online') void connect(true)
}

function move(index: number) {
  if (!canMove.value || cells.value[index]) return
  if (mode.value === 'local') {
    const next = playGridMove('connect-four', cells.value, turn.value, index % columns.value)
    if (!next) return
    cells.value = next.board
    turn.value = next.turn
    if (next.winner || next.draw) resultDialog.value?.showModal()
    return
  }
  void action('move', index % columns.value)
}

function moveGomoku(x: number, y: number) {
  if (!canMove.value || props.game !== 'gomoku') return
  if (mode.value === 'local') {
    const next = playGomokuMove(gomokuMoves.value, turn.value, x, y)
    if (!next) return
    gomokuMoves.value = next.moves
    turn.value = next.turn
    if (next.winner) resultDialog.value?.showModal()
    return
  }
  if (mode.value === 'online') void action('move', { x, y })
}

function handleGomokuCellClick(event: MouseEvent, x: number, y: number) {
  if (suppressNextClick) {
    suppressNextClick = false
    event.preventDefault()
    return
  }
  moveGomoku(x, y)
}

let pointerDrag:
  | {
      id: number
      startX: number
      startY: number
      startOriginX: number
      startOriginY: number
      cellWidth: number
      cellHeight: number
      moved: boolean
    }
  | undefined
let suppressNextClick = false

function onGomokuPointerDown(event: PointerEvent) {
  if (props.game !== 'gomoku' || event.button !== 0 || !event.isPrimary || !gomokuFrame.value) return
  const board = gomokuFrame.value.querySelector('.game-board')
  if (!(board instanceof HTMLElement)) return
  const bounds = board.getBoundingClientRect()
  pointerDrag = {
    id: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startOriginX: gomokuOrigin.value.x,
    startOriginY: gomokuOrigin.value.y,
    cellWidth: bounds.width / gomokuViewSize,
    cellHeight: bounds.height / gomokuViewSize,
    moved: false,
  }
  isPanning.value = true
  window.addEventListener('pointermove', onGomokuPointerMove)
  window.addEventListener('pointerup', onGomokuPointerUp)
  window.addEventListener('pointercancel', onGomokuPointerUp)
}

function onGomokuPointerMove(event: PointerEvent) {
  if (!pointerDrag || pointerDrag.id !== event.pointerId) return
  const deltaX = event.clientX - pointerDrag.startX
  const deltaY = event.clientY - pointerDrag.startY
  const pan = panGomokuView(
    { x: pointerDrag.startOriginX, y: pointerDrag.startOriginY },
    deltaX,
    deltaY,
    pointerDrag.cellWidth,
    pointerDrag.cellHeight,
  )
  pointerDrag.moved ||= pan.dragged
  if (pan.dragged) gomokuOrigin.value = pan.origin
}

function onGomokuPointerUp(event: PointerEvent) {
  if (!pointerDrag || pointerDrag.id !== event.pointerId) return
  if (pointerDrag.moved) {
    suppressNextClick = true
    setTimeout(() => (suppressNextClick = false), 0)
  }
  pointerDrag = undefined
  isPanning.value = false
  window.removeEventListener('pointermove', onGomokuPointerMove)
  window.removeEventListener('pointerup', onGomokuPointerUp)
  window.removeEventListener('pointercancel', onGomokuPointerUp)
}

function onGomokuKeydown(event: KeyboardEvent) {
  if (event.target !== gomokuFrame.value) return
  const directions: Record<string, { x: number; y: number }> = {
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
  }
  const direction = directions[event.key]
  if (!direction) return
  event.preventDefault()
  const step = panGomokuView(
    { x: gomokuOrigin.value.x, y: gomokuOrigin.value.y },
    -direction.x * 6,
    -direction.y * 6,
    6,
    6,
  )
  gomokuOrigin.value = step.origin
}

function canSelectCell(index: number) {
  if (!canMove.value || cells.value[index]) return false
  if (props.game !== 'connect-four') return true
  const column = index % columns.value
  return cells.value.some((cell, position) => position % columns.value === column && cell === null)
}

function rematch() {
  resultDialog.value?.close()
  if (mode.value === 'local') {
    resetBoard()
    return
  }
  void action('restart')
}

watch(hostLeft, (left) => {
  if (left) {
    resultDialog.value?.close()
    emit('close', 'The host left the game. You have been returned to the arcade.')
  }
})

onBeforeUnmount(() => {
  isPanning.value = false
  window.removeEventListener('pointermove', onGomokuPointerMove)
  window.removeEventListener('pointerup', onGomokuPointerUp)
  window.removeEventListener('pointercancel', onGomokuPointerUp)
})

</script>

<template>
  <section
    class="game-screen"
    :class="{
      'is-setup': !room && !localStarted,
      'is-gomoku-active': props.game === 'gomoku' && Boolean(room || localStarted),
    }"
    :aria-label="title + ' game'"
    @keydown.esc="handleEscape"
  >
    <div class="toolbar">
      <button class="close" @click="closeGame">← Arcade</button>
    </div>
    <h2>{{ title }}</h2>
    <section v-if="!room && !localStarted" class="setup">
      <p class="setup-kicker">A game for two</p>
      <fieldset class="mode-options" :disabled="busy">
        <legend>How would you like to play?</legend>
        <label class="mode-card">
          <input type="radio" v-model="mode" value="local" name="mode" />
          <span class="mode-symbol" aria-hidden="true">2P</span>
          <span class="mode-copy">
            <strong>Local play</strong>
            <small>Two players, one device</small>
          </span>
        </label>
        <label class="mode-card">
          <input type="radio" v-model="mode" value="online" name="mode" />
          <span class="mode-symbol online-symbol" aria-hidden="true">↗</span>
          <span class="mode-copy">
            <strong>Play online</strong>
            <small>Invite a friend to your game</small>
          </span>
        </label>
      </fieldset>
      <template v-if="mode">
        <p class="setup-intro" aria-live="polite">
          {{ mode === 'online' ? 'Create a room, then share the invite link.' : 'Pass the device between players. X takes the first turn.' }}
        </p>
        <button class="action" :disabled="busy" @click="startSelectedMode">
          {{ mode === 'online' ? (busy ? 'Creating room…' : 'Create online game') : 'Start local game' }}
        </button>
      </template>
      <p v-else class="setup-intro setup-placeholder">Select a mode to see how to get started.</p>
    </section>
    <div v-else class="game-layout" :class="{ 'gomoku-layout': props.game === 'gomoku' }">
      <section class="play-panel" :aria-label="title + ' board area'">
        <p class="turn-message" role="status">{{ turnMessage }}</p>
        <p v-if="props.game === 'gomoku'" id="gomoku-pan-hint" class="gomoku-pan-hint">
          Drag to move the board; use arrow keys when the board window is focused.
        </p>
        <div
          ref="gomokuFrame"
          class="board-scroll"
          :class="{ 'gomoku-board-frame': props.game === 'gomoku', 'is-panning': isPanning }"
          :tabindex="props.game === 'gomoku' ? 0 : undefined"
          :role="props.game === 'gomoku' ? 'region' : undefined"
          :aria-label="props.game === 'gomoku' ? 'Movable Gomoku board window' : undefined"
          :aria-describedby="props.game === 'gomoku' ? 'gomoku-pan-hint' : undefined"
          @pointerdown="onGomokuPointerDown"
          @keydown="onGomokuKeydown"
        >
          <div
            v-if="props.game === 'gomoku'"
            class="game-board gomoku"
            :style="{
              gridTemplateColumns: `repeat(${gomokuViewSize}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${gomokuViewSize}, minmax(0, 1fr))`,
            }"
            role="grid"
            aria-label="Gomoku board window"
          >
            <button
              v-for="tile in gomokuTiles"
              :key="`${tile.x},${tile.y}`"
              class="cell"
              :class="{ occupied: !!tile.mark, 'mark-x': tile.mark === 'X', 'mark-o': tile.mark === 'O' }"
              :aria-disabled="!canMove || !!tile.mark"
              :aria-label="`Row ${tile.y}, column ${tile.x}, ${tile.mark || 'empty'}`"
              role="gridcell"
              @click="handleGomokuCellClick($event, tile.x, tile.y)"
            >
              {{ tile.mark }}
            </button>
          </div>
          <div
            v-else
            class="game-board"
            :class="'connect-four'"
            :style="{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }"
            role="grid"
            aria-label="Connect Four board"
          >
            <button
              v-for="(cell, index) in cells"
              :key="index"
              class="cell"
              :class="{ occupied: !!cell, 'mark-x': cell === 'X', 'mark-o': cell === 'O' }"
              :disabled="!canSelectCell(index)"
              :aria-label="`Column ${index % columns + 1}, row ${Math.floor(index / columns) + 1}, ${cell || 'empty'}`"
              role="gridcell"
              @click="move(index)"
            >
              {{ cell }}
            </button>
          </div>
        </div>
      </section>
      <aside class="game-sidebar">
        <div class="sidebar-actions">
          <button v-if="mode && !room" class="secondary" @click="returnToModes">
            Game modes
          </button>
          <button v-if="localStarted || state?.ready" class="secondary" :disabled="busy" @click="rematch">
            New round
          </button>
        </div>
        <section class="online-room">
          <template v-if="mode === 'local'">
            <div class="room-status connected">
              <span aria-hidden="true" />
              <strong>Local two-player game</strong>
            </div>
            <p class="room-help">Pass the device between players. X takes the first turn.</p>
          </template>
          <template v-else-if="state">
            <div class="room-status" :class="{ connected: state.ready }">
              <span aria-hidden="true" />
              <strong>
                {{
                  state.ready
                    ? 'Opponent joined — ready to play'
                    : state.role === 'host'
                      ? 'Room created — waiting for your opponent'
                      : 'Waiting for the host'
                }}
              </strong>
            </div>
            <p class="room-help">
              {{
                state.ready
                  ? 'Both players are here. Choose a mark to start this round.'
                  : state.role === 'host'
                    ? 'Share your invite link. You can resend it if your opponent leaves.'
                    : 'Keep this page open while you wait for the host.'
              }}
            </p>
            <div v-if="state.role === 'host'" class="invite-row">
              <input
                ref="inviteInput"
                :value="invite"
                readonly
                aria-label="Game invite link"
                @focus="inviteInput?.select()"
              />
              <button class="secondary" @click="copy(inviteInput)">
                {{ copied ? 'Copied' : 'Copy link' }}
              </button>
            </div>
            <template v-if="state.ready">
              <p class="mark-prompt">
                {{
                  state.marksReady
                    ? 'Both marks are set. X takes the first turn.'
                    : state.you
                      ? `You chose ${state.you}. Waiting for your opponent to choose.`
                      : 'Choose X or O for this game. Your opponent chooses too.'
                }}
              </p>
              <div class="mark-options" role="group" aria-label="Choose your mark">
                <button
                  v-for="mark in marks"
                  :key="mark"
                  class="mark-option"
                  :class="{ selected: state.you === mark }"
                  :aria-pressed="state.you === mark"
                  :disabled="
                    busy ||
                    (hasMoves && state.you !== mark) ||
                    ((state.marks.host === mark || state.marks.guest === mark) && state.you !== mark)
                  "
                  @click="chooseMark(mark)"
                >
                  Choose {{ mark }}
                </button>
              </div>
            </template>
          </template>
          <button v-else-if="mode === 'online'" class="action" :disabled="busy" @click="connect(false)">
            {{ busy ? 'Joining…' : 'Join game' }}
          </button>
        </section>
        <section class="game-info">
          <h3>How to play</h3>
          <p v-if="props.game === 'connect-four'">Drop your disc into a column. Connect four in a row horizontally, vertically, or diagonally to win.</p>
          <p v-else>Place stones on the intersections. Be the first player to connect five in a row horizontally, vertically, or diagonally.</p>
          <p class="info-tip">X moves first. A completed board stays visible until you start another round.</p>
        </section>
        <p v-if="opponentLeft" class="departure-alert" role="alert">
          <span>Your opponent left. This round ended; share the invite link to play again.</span>
          <button class="secondary" @click="opponentLeft = false">Dismiss</button>
        </p>
      </aside>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <dialog ref="resultDialog" class="result-dialog" aria-labelledby="result-title">
      <h3 id="result-title">{{ result }}</h3>
      <div class="result-actions">
        <button class="action" autofocus :disabled="busy" @click="rematch">Play another round</button>
        <button class="secondary" @click="resultDialog?.close()">View board</button>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.sidebar-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.sidebar-actions:empty { display: none; }
.game-screen {
  box-sizing: border-box;
  width: 100%;
  min-height: 100dvh;
  margin: 0;
  padding: clamp(8px, 1.4vw, 16px);
  background: #f7f3e5;
  color: #263b32;
}
.game-screen.is-gomoku-active {
  display: flex;
  height: 100dvh;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}
h2 {
  margin: 12px 0 16px;
  font-size: clamp(1.25rem, 3vw, 1.75rem);
  text-align: center;
}
.setup,
.online-room {
  text-align: center;
}
.setup {
  display: grid;
  gap: 18px;
  width: min(100%, 720px);
  margin: 18px auto 0;
}
.game-screen.is-setup {
  display: flex;
  flex-direction: column;
}
.game-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(280px, 0.75fr);
  align-items: stretch;
  gap: clamp(10px, 1.4vw, 16px);
  margin-top: 12px;
}
.is-gomoku-active .game-layout {
  flex: 1;
  min-height: 0;
  margin-top: 0;
  grid-template-rows: minmax(0, 1fr);
}
.play-panel,
.game-sidebar {
  box-sizing: border-box;
  min-width: 0;
  border: 1px solid #c5c6b8;
}
.play-panel {
  display: flex;
  min-height: min(70vh, 800px);
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: clamp(10px, 1.4vw, 18px);
  background: #e9e9df;
}
.is-gomoku-active .play-panel {
  min-height: 0;
  overflow: hidden;
  padding: clamp(6px, 1vw, 12px);
}
.game-sidebar {
  display: grid;
  align-content: start;
  gap: 12px;
  padding: clamp(12px, 1.5vw, 18px);
  background: #fffdf6;
  text-align: left;
}
.is-gomoku-active .game-sidebar {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
}
.game-sidebar .online-room {
  text-align: center;
}
.game-info {
  padding: 14px;
  border: 1px solid #c5cdbc;
  background: #f5f3e8;
  font: 15px/1.6 system-ui, sans-serif;
}
.game-info h3 {
  margin: 0 0 10px;
  font: 700 20px/1.3 system-ui, sans-serif;
}
.game-info p {
  margin: 0 0 12px;
  font: inherit;
}
.game-info .info-tip {
  margin: 14px 0 0;
  padding-top: 12px;
  border-top: 1px solid #c7cdbc;
  color: #536454;
}
.play-panel .turn-message {
  margin-top: 0;
}
.gomoku-board-frame {
  display: flex;
  box-sizing: border-box;
  container-type: size;
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.gomoku-board-frame.is-panning {
  cursor: grabbing;
}
.gomoku-pan-hint {
  margin: 0 0 4px;
  color: #536454;
  font: 13px/1.35 system-ui, sans-serif;
  text-align: center;
}
.is-setup h2 {
  margin-top: clamp(26px, 6vh, 58px);
  font-size: clamp(34px, 4vw, 46px);
}
.is-setup .setup {
  margin: auto;
}
.setup-kicker {
  margin: 0;
  color: #647563;
  font: 700 12px/1.3 system-ui, sans-serif;
  letter-spacing: 0.16em;
  text-align: center;
  text-transform: uppercase;
}
.mode-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin: 0;
  padding: 22px;
  border: 1px solid #9da88f;
  background: #f2f0e2;
}
.mode-options legend {
  padding: 0 10px;
  color: #263b32;
  font: 700 17px/1.4 system-ui, sans-serif;
}
.mode-card {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 112px;
  padding: 18px;
  border: 1px solid #aeb8a1;
  background: #eef0df;
  cursor: pointer;
  text-align: left;
  transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease;
}
.mode-card:hover {
  border-color: #536c59;
  transform: translateY(-2px);
}
.mode-card:has(:checked) {
  background: #dce8cf;
  border-color: #536c59;
  box-shadow: inset 0 0 0 2px #536c59;
}
.mode-card:focus-within {
  outline: 3px solid #b57938;
  outline-offset: 3px;
}
.mode-card input {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  margin: 0;
  accent-color: #536c59;
}
.mode-symbol {
  display: grid;
  width: 48px;
  height: 48px;
  flex: 0 0 48px;
  place-items: center;
  border: 1px solid #a3ad98;
  background: #faf7e9;
  color: #344d3e;
  font: 700 16px/1 monospace;
}
.online-symbol {
  font: 700 28px/1 system-ui, sans-serif;
}
.mode-copy {
  min-width: 0;
}
.mode-copy strong,
.mode-copy small {
  display: block;
}
.mode-copy strong {
  font: 700 19px/1.3 system-ui, sans-serif;
}
.mode-copy small {
  margin-top: 6px;
  color: #536454;
  font: 14px/1.4 system-ui, sans-serif;
}
.setup .action {
  justify-self: center;
  min-width: min(100%, 310px);
  min-height: 50px;
  padding: 12px 22px;
  border: 1px solid #263b32;
  background: #324e40;
  color: #fcf9e9;
  font: 700 16px/1.3 system-ui, sans-serif;
  cursor: pointer;
  transition: background-color 140ms ease, transform 140ms ease;
}
.setup-intro {
  box-sizing: border-box;
  width: min(100%, 600px);
  margin: 0 auto;
  padding: 14px 18px;
  border-left: 4px solid #78906f;
  background: #f0efdf;
  font: 15px/1.5 system-ui, sans-serif;
  text-align: left;
}
.setup-placeholder {
  color: #536454;
  text-align: center;
}
.setup .action:hover:not(:disabled) {
  background: #263f34;
  transform: translateY(-1px);
}
.setup .action:disabled {
  cursor: wait;
  opacity: 0.7;
}
.setup .action:focus-visible {
  outline: 3px solid #b57938;
  outline-offset: 3px;
}
.setup .action:active:not(:disabled) {
  transform: translateY(0);
}
.room-help,
.mark-prompt,
.turn-message {
  margin: 10px auto;
  line-height: 1.45;
}
.room-status {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 9px;
  width: fit-content;
  max-width: 100%;
  margin: 0 auto;
  padding: 9px 14px;
  border: 1px solid #d6cdb1;
  border-radius: 999px;
  background: #eeeadb;
}
.room-status > span {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ad6d36;
}
.room-status.connected > span {
  background: #4e875d;
  box-shadow: 0 0 0 3px #4e875d2b;
}
.invite-row {
  display: flex;
  justify-content: center;
  gap: 8px;
  max-width: 580px;
  margin: 12px auto;
}
.invite-row input {
  min-width: 0;
  flex: 1;
  padding: 7px;
  border: 1px solid #9aa18e;
  border-radius: 4px;
  background: #fffdf6;
  color: #263b32;
}
.invite-row button {
  white-space: nowrap;
}
.mark-options {
  display: flex;
  justify-content: center;
  gap: 8px;
}
.mark-option,
.action,
.secondary,
.close {
  padding: 8px 12px;
  border: 1px solid #334438;
  border-radius: 5px;
  background: #e8ebd9;
  color: #263b32;
  font-weight: bold;
  cursor: pointer;
}
button:focus-visible,
input:focus-visible {
  outline: 3px solid #e08b48;
  outline-offset: 2px;
}
.action {
  background: #324e40;
  color: #fcf9e9;
}
.mark-option.selected {
  background: #d3e2ce;
  outline: 2px solid #4e875d;
}
button:disabled {
  cursor: not-allowed;
  opacity: 0.62;
}
.turn-message {
  width: fit-content;
  max-width: 100%;
  padding: 8px 14px;
  border: 1px solid #c9d4c3;
  border-radius: 999px;
  background: #e9efe3;
  color: #263b32;
  font-weight: bold;
}
.game-board {
  display: grid;
  gap: 4px;
  box-sizing: border-box;
  width: min(100%, 620px, 62vh);
  margin: 14px auto;
  padding: 8px;
  aspect-ratio: 1;
  touch-action: manipulation;
}
.game-board.connect-four {
  width: min(100%, 620px, calc(62vh * 7 / 6));
  aspect-ratio: 7 / 6;
  padding: 10px;
  border: 2px solid #355a70;
  background: #527d91;
}
.game-board.gomoku {
  width: min(100%, 720px, 100cqh);
  max-width: 100%;
  max-height: 100%;
  margin: 0;
  aspect-ratio: 1;
  touch-action: none;
}
.cell {
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 0;
  color: #263b32;
  font-size: clamp(8px, 2.8vw, 24px);
  font-weight: 900;
  line-height: 1;
}
.connect-four .cell {
  border-radius: 50%;
  background: #e8e4d2;
}
.connect-four .cell.mark-x {
  background: #b75c4d;
  color: #fff7e7;
}
.connect-four .cell.mark-o {
  background: #f0d07a;
  color: #373522;
}
.gomoku {
  gap: 0;
  padding: 0;
  background-color: #e8d9b6;
  background-image:
    linear-gradient(to right, #826f4c 1px, transparent 1px),
    linear-gradient(to bottom, #826f4c 1px, transparent 1px);
  background-size: 6.666667% 6.666667%;
  outline: 1px solid #826f4c;
  outline-offset: -1px;
}
.gomoku .cell {
  display: grid;
  place-items: center;
  background: transparent;
  font-size: clamp(7px, 2.3vw, 23px);
}
.gomoku .cell.mark-x {
  border-radius: 50%;
  background: radial-gradient(circle at 35% 28%, #58665b, #28372f 72%);
  box-shadow: 0 1px 3px #263b3270;
  color: #fffdf2;
}
.gomoku .cell.mark-o {
  border: 1px solid #a69b7c;
  border-radius: 50%;
  background: radial-gradient(circle at 34% 26%, #fffef7, #d9cfb5 76%);
  box-shadow: 0 1px 3px #263b3270;
  color: #554c3b;
}
.gomoku .cell:disabled {
  opacity: 1;
}
.gomoku .cell:not(:disabled):hover {
  border-radius: 50%;
  background-color: #cfbd92a8;
}
.departure-alert {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid #ad6d36;
  background: #fff0d9;
}
.result-dialog {
  width: min(86vw, 340px);
  padding: 22px;
  border: 2px solid #334438;
  background: #fbf9ed;
  color: #263b32;
  text-align: center;
}
.result-actions {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 16px;
}
.result-dialog::backdrop {
  background: #17241c88;
}
@media (max-width: 520px) {
  .invite-row {
    flex-wrap: wrap;
  }
  .invite-row input {
    flex-basis: 100%;
  }
  .game-board {
    width: min(100%, 54vh);
  }
}
@media (max-width: 560px) {
  .mode-options {
    grid-template-columns: 1fr;
    padding: 16px;
  }
  .mode-card {
    min-height: 88px;
    padding: 14px;
  }
  .is-setup h2 {
    margin-top: 28px;
  }
  .is-setup .setup {
    margin-top: 32px;
    margin-bottom: auto;
  }
}
@media (max-width: 760px) {
  .game-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .play-panel {
    min-height: auto;
    padding: 8px;
  }
  .game-board {
    width: min(100%, 92vw, 64vh);
  }
  .game-board.connect-four {
    width: min(100%, 92vw, calc(64vh * 7 / 6));
  }
  .game-screen.is-gomoku-active .game-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 0.38fr);
    gap: 8px;
  }
  .game-screen.is-gomoku-active .play-panel {
    min-height: 0;
    padding: 6px;
  }
  .game-screen.is-gomoku-active .game-sidebar {
    min-height: 0;
    padding: 8px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mode-card,
  .setup .action {
    transition: none;
  }
}
</style>