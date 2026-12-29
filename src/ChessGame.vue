<script setup lang="ts">
import { Chess, type Square } from 'chess.js'
import { computed, ref, shallowRef, watch } from 'vue'
import { chessPieceImages } from './chessPieces'
import { createChessGame, getChessResult, type ChessMove, type ChessPromotion } from './chessGame'
import { useTicRoom, type RoomState } from './useTicRoom'

const emit = defineEmits<{ close: [message?: string] }>()
const resultDialog = ref<HTMLDialogElement>()
const promotionDialog = ref<HTMLDialogElement>()
const inviteInput = ref<HTMLInputElement | null>(null)
const chess = shallowRef(new Chess())
const renderVersion = ref(0)
const mode = ref<'local' | 'online' | null>(new URL(location.href).searchParams.has('room') ? 'online' : null)
const localStarted = ref(false)
const selected = ref<Square | null>(null)
const pendingPromotion = ref<{ from: Square; to: Square } | null>(null)
const opponentLeft = ref(false)
let lastGuestDepartures = 0
const files = 'abcdefgh'
const pieceNames: Record<string, string> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
}
const result = computed(() => {
  renderVersion.value
  return getChessResult(chess.value)
})
const finished = computed(() => result.value !== null)
const currentMark = computed(() => (chess.value.turn() === 'w' ? 'X' : 'O'))
const myColor = computed(() => (state.value?.you === 'O' ? 'b' : 'w'))
const flipped = computed(() => mode.value === 'online' && state.value?.you === 'O')
const rows = computed(() => {
  renderVersion.value
  const board = chess.value.board().map((row, rankIndex) =>
    row.map((piece, fileIndex) => ({
      square: `${files[fileIndex]}${8 - rankIndex}` as Square,
      piece,
    })),
  )
  return flipped.value ? board.reverse().map((row) => row.reverse()) : board
})
const legalMoves = computed(() => {
  renderVersion.value
  if (!selected.value) return []
  return chess.value.moves({ square: selected.value, verbose: true })
})
const lastMove = computed(() => {
  renderVersion.value
  return chess.value.history({ verbose: true }).at(-1)
})
const checkSquare = computed(() => {
  renderVersion.value
  if (!chess.value.isCheck()) return null
  return chess.value.board().flat().find((piece) => piece?.type === 'k' && piece.color === chess.value.turn())
    ? chess.value.board().flatMap((row, rankIndex) =>
        row.map((piece, fileIndex) =>
          piece?.type === 'k' && piece.color === chess.value.turn()
            ? (`${files[fileIndex]}${8 - rankIndex}` as Square)
            : null,
        ),
      ).flat().find(Boolean) || null
    : null
})
const canMove = computed(() => {
  if (finished.value || pendingPromotion.value) return false
  if (mode.value === 'local') return true
  return (
    mode.value === 'online' &&
    !busy.value &&
    state.value?.ready === true &&
    state.value.marksReady &&
    state.value.you === currentMark.value
  )
})
const turnMessage = computed(() => {
  if (result.value) return result.value
  if (mode.value === 'local') return `${chess.value.turn() === 'w' ? 'White' : 'Black'} to move${chess.value.isCheck() ? ' — check' : ''}.`
  if (!mode.value) return 'Choose a game mode to begin.'
  if (!state.value) return room.value ? 'Joining the room…' : 'Create a room and invite a friend.'
  if (!state.value.ready)
    return state.value.role === 'host' ? 'Waiting for an opponent…' : 'Waiting for the host…'
  if (!state.value.marksReady) return 'Both players choose White or Black to start.'
  if (state.value.you !== currentMark.value)
    return `Waiting for ${chess.value.turn() === 'w' ? 'White' : 'Black'}…`
  return `Your move — ${chess.value.turn() === 'w' ? 'White' : 'Black'}${chess.value.isCheck() ? ' is in check' : ''}.`
})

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
  chessMove,
  copy,
  leave: leaveRoom,
} = useTicRoom((data: RoomState) => {
  if (data.guestDepartures > lastGuestDepartures) opponentLeft.value = true
  lastGuestDepartures = data.guestDepartures
  const wasFinished = getChessResult(chess.value)
  chess.value = createChessGame(data.chessMoves)
  renderVersion.value++
  if (getChessResult(chess.value) && !wasFinished) resultDialog.value?.showModal()
  if (!getChessResult(chess.value)) resultDialog.value?.close()
}, 'chess')

function closeGame() {
  leaveRoom()
  emit('close')
}

function handleEscape(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('dialog[open]')) return
  closeGame()
}

function startLocal() {
  mode.value = 'local'
  localStarted.value = true
  chess.value = new Chess()
  renderVersion.value++
  selected.value = null
  opponentLeft.value = false
}

function returnToModes() {
  if (room.value) return
  resultDialog.value?.close()
  chess.value = new Chess()
  renderVersion.value++
  selected.value = null
  localStarted.value = false
  mode.value = null
}

function startSelectedMode() {
  if (mode.value === 'local') startLocal()
  else if (mode.value === 'online') void connect(true)
}

function squareLabel(square: { square: Square; piece: { color: 'w' | 'b'; type: string } | null }) {
  if (!square.piece) return `${square.square}, empty`
  return `${square.square}, ${square.piece.color === 'w' ? 'White' : 'Black'} ${pieceNames[square.piece.type]}`
}

function chooseSquare(square: Square) {
  if (!canMove.value) return
  if (selected.value) {
    const candidateMoves = legalMoves.value.filter((move) => move.to === square)
    if (candidateMoves.length) {
      if (candidateMoves.some((move) => move.promotion)) {
        pendingPromotion.value = { from: candidateMoves[0]!.from, to: square }
        promotionDialog.value?.showModal()
      } else {
        void commitMove({ from: selected.value, to: square })
      }
      return
    }
  }
  const piece = chess.value.get(square)
  if (piece?.color === (mode.value === 'local' ? chess.value.turn() : myColor.value)) {
    selected.value = square
    return
  }
  selected.value = null
}

async function commitMove(move: ChessMove) {
  selected.value = null
  pendingPromotion.value = null
  promotionDialog.value?.close()
  if (mode.value === 'local') {
    try {
      chess.value.move(move)
      renderVersion.value++
      if (finished.value) resultDialog.value?.showModal()
    } catch {
      return
    }
  } else {
    await chessMove(move)
  }
}

function promote(piece: ChessPromotion) {
  if (!pendingPromotion.value) return
  void commitMove({ ...pendingPromotion.value, promotion: piece })
}

function rematch() {
  resultDialog.value?.close()
  selected.value = null
  if (mode.value === 'local') {
    chess.value = new Chess()
    renderVersion.value++
  } else {
    void action('restart')
  }
}

watch(hostLeft, (left) => {
  if (left) {
    resultDialog.value?.close()
    emit('close', 'The host left the game. You have been returned to the arcade.')
  }
})

</script>

<template>
  <section
    class="game-screen"
    :class="{ 'is-setup': !room && !localStarted }"
    aria-label="Chess game"
    @keydown.esc="handleEscape"
  >
    <div class="toolbar">
      <button class="close" @click="closeGame">← Arcade</button>
    </div>
    <h2>Chess</h2>
    <section v-if="!room && !localStarted" class="setup">
      <p class="setup-kicker">A game of strategy for two</p>
      <fieldset class="mode-options" :disabled="busy">
        <legend>How would you like to play?</legend>
        <label class="mode-card">
          <input v-model="mode" type="radio" value="local" name="chess-mode" />
          <span class="mode-symbol" aria-hidden="true">2P</span>
          <span class="mode-copy"><strong>Local play</strong><small>Two players, one device</small></span>
        </label>
        <label class="mode-card">
          <input v-model="mode" type="radio" value="online" name="chess-mode" />
          <span class="mode-symbol online-symbol" aria-hidden="true">↗</span>
          <span class="mode-copy"><strong>Play online</strong><small>Invite a friend to your game</small></span>
        </label>
      </fieldset>
      <template v-if="mode">
        <p class="setup-intro" aria-live="polite">{{ mode === 'online' ? 'Create a room, then share the invite link.' : 'Pass the device between players. White moves first.' }}</p>
        <button class="action" :disabled="busy" @click="startSelectedMode">
          {{ mode === 'online' ? (busy ? 'Creating room…' : 'Create online game') : 'Start local game' }}
        </button>
      </template>
      <p v-else class="setup-intro setup-placeholder">Select a mode to see how to get started.</p>
    </section>
    <div v-if="room || localStarted" class="game-layout">
      <section class="play-panel" aria-label="Chess board area">
        <p class="turn-message" role="status">{{ turnMessage }}</p>
        <div class="chess-board" role="grid" aria-label="Chess board" :aria-disabled="!canMove">
          <template v-for="row in rows" :key="row[0]?.square">
            <button
              v-for="square in row"
              :key="square.square"
              class="square"
              :class="{
                light: (files.indexOf(square.square[0]!) + Number(square.square[1])) % 2 === 0,
                dark: (files.indexOf(square.square[0]!) + Number(square.square[1])) % 2 !== 0,
                selected: selected === square.square,
                'legal-target': legalMoves.some((move) => move.to === square.square),
                'last-move': lastMove?.from === square.square || lastMove?.to === square.square,
                checked: checkSquare === square.square,
              }"
              :disabled="!canMove"
              :aria-label="squareLabel(square)"
              role="gridcell"
              @click="chooseSquare(square.square)"
            >
              <img v-if="square.piece" class="piece-image" :src="chessPieceImages[square.piece.color][square.piece.type]" alt="" draggable="false" />
              <span v-if="files.indexOf(square.square[0]!) === (flipped ? 7 : 0)" class="rank-label" aria-hidden="true">{{ square.square[1] }}</span>
              <span v-if="Number(square.square[1]) === (flipped ? 8 : 1)" class="file-label" aria-hidden="true">{{ square.square[0] }}</span>
            </button>
          </template>
        </div>
      </section>
      <aside class="game-sidebar">
        <div class="sidebar-actions">
          <button v-if="mode && !room" class="secondary" @click="returnToModes">Game modes</button>
          <button v-if="localStarted || state?.ready" class="secondary" :disabled="busy" @click="rematch">
            New game
          </button>
        </div>
        <section class="online-room">
          <template v-if="mode === 'local'">
            <div class="room-status connected"><span aria-hidden="true" /><strong>Local two-player game</strong></div>
            <p class="room-help">Pass the device between players. White moves first.</p>
          </template>
          <template v-else-if="state">
            <div class="room-status" :class="{ connected: state.ready }">
              <span aria-hidden="true" />
              <strong>{{ state.ready ? 'Opponent joined — ready to play' : state.role === 'host' ? 'Room created — waiting for your opponent' : 'Waiting for the host' }}</strong>
            </div>
            <p class="room-help">
              {{ state.ready ? 'Choose White or Black for this game.' : state.role === 'host' ? 'Share your invite link. You can resend it if your opponent leaves.' : 'Keep this page open while you wait for the host.' }}
            </p>
            <div v-if="state.role === 'host'" class="invite-row">
              <input ref="inviteInput" :value="invite" readonly aria-label="Game invite link" @focus="inviteInput?.select()" />
              <button class="secondary" @click="copy(inviteInput)">{{ copied ? 'Copied' : 'Copy link' }}</button>
            </div>
            <template v-if="state.ready">
              <p class="mark-prompt">
                {{ state.marksReady ? 'Both sides are set. White moves first.' : state.you ? `You chose ${state.you === 'X' ? 'White' : 'Black'}. Waiting for your opponent.` : 'Choose White or Black. Your opponent chooses the other side.' }}
              </p>
              <div class="side-options" role="group" aria-label="Choose your chess side">
                <button
                  v-for="(side, index) in ['X', 'O'] as const"
                  :key="side"
                  class="side-option"
                  :class="{ selected: state.you === side }"
                  :aria-pressed="state.you === side"
                  :disabled="busy || (state.chessMoves.length > 0 && state.you !== side) || ((state.marks.host === side || state.marks.guest === side) && state.you !== side)"
                  @click="chooseMark(side)"
                >
                  Choose {{ index === 0 ? 'White' : 'Black' }}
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
          <p>Move White and Black pieces in turn. Select a piece to see its legal moves, then select a destination square.</p>
          <p class="info-tip">The king must be kept safe. Checkmate, stalemate, and draw conditions are handled automatically.</p>
        </section>
        <p v-if="opponentLeft" class="departure-alert" role="alert">
          <span>Your opponent left. This game ended; share the invite link to play again.</span>
          <button class="secondary" @click="opponentLeft = false">Dismiss</button>
        </p>
        <p v-if="error" role="alert">{{ error }}</p>
      </aside>
    </div>
    <p v-if="error && !room && !localStarted" role="alert">{{ error }}</p>
    <dialog ref="promotionDialog" class="promotion-dialog" aria-labelledby="promotion-title" @cancel.prevent="promotionDialog?.close(); pendingPromotion = null">
      <h3 id="promotion-title">Promote pawn</h3>
      <div class="promotion-options">
        <button v-for="piece in ['q', 'r', 'b', 'n'] as const" :key="piece" class="promotion-piece" @click="promote(piece)">
          <img :src="chessPieceImages[chess.turn()][piece]" alt="" draggable="false" /> <span>{{ pieceNames[piece] }}</span>
        </button>
      </div>
    </dialog>
    <dialog ref="resultDialog" class="result-dialog" aria-labelledby="result-title">
      <h3 id="result-title">{{ result }}</h3>
      <div class="result-actions">
        <button class="action" autofocus :disabled="busy" @click="rematch">Play another game</button>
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
.game-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(280px, 0.75fr);
  align-items: stretch;
  gap: clamp(10px, 1.4vw, 16px);
  margin-top: 12px;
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
.game-sidebar {
  display: grid;
  align-content: start;
  gap: 12px;
  padding: clamp(12px, 1.5vw, 18px);
  background: #fffdf6;
  text-align: left;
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
.toolbar { display: flex; justify-content: space-between; gap: 10px; }
h2 { margin: 12px 0 16px; text-align: center; }
.setup, .play-area { text-align: center; }
.setup { display: grid; gap: 18px; width: min(100%, 720px); margin: 18px auto 0; }
.game-screen.is-setup { display: flex; flex-direction: column; }
.is-setup h2 { margin-top: clamp(26px, 6vh, 58px); font-size: clamp(34px, 4vw, 46px); }
.is-setup .setup { margin: auto; }
.setup-kicker { margin: 0; color: #647563; font: 700 12px/1.3 system-ui, sans-serif; letter-spacing: 0.16em; text-align: center; text-transform: uppercase; }
.mode-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 0; padding: 22px; border: 1px solid #9da88f; background: #f2f0e2; }
.mode-options legend { padding: 0 10px; color: #263b32; font: 700 17px/1.4 system-ui, sans-serif; }
.mode-card { display: flex; align-items: center; gap: 14px; min-height: 112px; padding: 18px; border: 1px solid #aeb8a1; background: #eef0df; cursor: pointer; text-align: left; transition: background-color 140ms ease, border-color 140ms ease, transform 140ms ease; }
.mode-card:hover { border-color: #536c59; transform: translateY(-2px); }
.mode-card:has(:checked) { background: #dce8cf; border-color: #536c59; box-shadow: inset 0 0 0 2px #536c59; }
.mode-card:focus-within { outline: 3px solid #b57938; outline-offset: 3px; }
.mode-card input { width: 18px; height: 18px; flex: 0 0 18px; margin: 0; accent-color: #536c59; }
.mode-symbol { display: grid; width: 48px; height: 48px; flex: 0 0 48px; place-items: center; border: 1px solid #a3ad98; background: #faf7e9; color: #344d3e; font: 700 16px/1 monospace; }
.online-symbol { font: 700 28px/1 system-ui, sans-serif; }
.mode-copy { min-width: 0; }
.mode-copy strong, .mode-copy small { display: block; }
.mode-copy strong { font: 700 19px/1.3 system-ui, sans-serif; }
.mode-copy small { margin-top: 6px; color: #536454; font: 14px/1.4 system-ui, sans-serif; }
.setup-intro { box-sizing: border-box; width: min(100%, 600px); margin: 0 auto; padding: 14px 18px; border-left: 4px solid #78906f; background: #f0efdf; font: 15px/1.5 system-ui, sans-serif; text-align: left; }
.setup-placeholder { color: #536454; text-align: center; }
.setup .action { justify-self: center; min-width: min(100%, 310px); min-height: 50px; padding: 12px 22px; border: 1px solid #263b32; background: #324e40; color: #fcf9e9; font: 700 16px/1.3 system-ui, sans-serif; cursor: pointer; transition: background-color 140ms ease, transform 140ms ease; }
.setup .action:hover:not(:disabled) { background: #263f34; transform: translateY(-1px); }
.setup .action:disabled { cursor: wait; opacity: .7; }
.setup .action:focus-visible { outline: 3px solid #b57938; outline-offset: 3px; }
.setup .action:active:not(:disabled) { transform: translateY(0); }
.room-status { display: flex; justify-content: center; align-items: center; gap: 9px; width: fit-content; max-width: 100%; margin: 0 auto; padding: 9px 14px; border: 1px solid #d6cdb1; border-radius: 999px; background: #eeeadb; }
.room-status > span { width: 10px; height: 10px; border-radius: 50%; background: #ad6d36; }
.room-status.connected > span { background: #4e875d; box-shadow: 0 0 0 3px #4e875d2b; }
.room-help, .mark-prompt { margin: 10px auto; line-height: 1.45; }
.invite-row { display: flex; justify-content: center; gap: 8px; max-width: 580px; margin: 12px auto; }
.invite-row input { min-width: 0; flex: 1; padding: 7px; border: 1px solid #9aa18e; border-radius: 4px; background: #fffdf6; color: #263b32; }
.side-options, .promotion-options { display: flex; justify-content: center; gap: 8px; }
.close, .secondary, .side-option, .action, .promotion-piece { padding: 8px 12px; border: 1px solid #334438; border-radius: 5px; background: #e8ebd9; color: #263b32; font-weight: bold; cursor: pointer; }
.action { background: #324e40; color: #fcf9e9; }
.side-option.selected { background: #d3e2ce; outline: 2px solid #4e875d; }
button:focus-visible, input:focus-visible { outline: 3px solid #e08b48; outline-offset: 2px; }
button:disabled { cursor: not-allowed; opacity: .68; }
.turn-message { width: fit-content; max-width: 100%; margin: 10px auto; padding: 8px 14px; border: 1px solid #c9d4c3; border-radius: 999px; background: #e9efe3; font-weight: bold; }
.chess-board { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); grid-template-rows: repeat(8, minmax(0, 1fr)); width: min(100%, 620px, 68vh); aspect-ratio: 1; margin: 14px auto; border: 8px solid #604b37; box-shadow: 0 3px 8px #263b3250; touch-action: manipulation; container-type: inline-size; }
.square { position: relative; display: grid; place-items: center; min-width: 0; min-height: 0; padding: 0; border: 0; }
.square:disabled { opacity: 1; }
.square.light { background: #f0dfbd; }
.square.dark { background: #70896e; }
.square.last-move { box-shadow: inset 0 0 0 100vmax #e8d87855; }
.square.selected { box-shadow: inset 0 0 0 4px #e58b3b; z-index: 1; }
.square.checked { background: #bd5548; }
.square.legal-target::after { content: ''; position: absolute; width: 22%; aspect-ratio: 1; border-radius: 50%; background: #263b3270; }
.square.legal-target:has(.piece-image)::after { width: 82%; background: transparent; border: 4px solid #263b3270; }
.piece-image { z-index: 1; width: 88%; height: 88%; object-fit: contain; pointer-events: none; user-select: none; }
.rank-label, .file-label { position: absolute; z-index: 2; font: bold clamp(8px, 1.5vw, 12px)/1 Arial, sans-serif; color: #344536; }
.rank-label { top: 3px; left: 3px; }
.file-label { right: 3px; bottom: 3px; }
.square.dark .rank-label, .square.dark .file-label { color: #f7f0dd; }
.departure-alert { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 10px; margin: 12px auto; padding: 10px; border: 1px solid #d49b66; background: #fff0d3; }
.result-dialog, .promotion-dialog { max-width: min(90vw, 420px); padding: 22px; border: 2px solid #334438; background: #f7f3e5; color: #263b32; text-align: center; }
.result-dialog::backdrop, .promotion-dialog::backdrop { background: #17241f88; }
.result-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
.promotion-piece { display: grid; justify-items: center; gap: 4px; min-width: 62px; }
.promotion-piece img { width: 40px; height: 40px; object-fit: contain; pointer-events: none; }
.promotion-piece span { font-size: 12px; }
@media (max-width: 500px) {
  .chess-board { width: min(100%, 92vw, 60vh); border-width: 5px; }
}
@media (max-width: 560px) {
  .mode-options { grid-template-columns: 1fr; padding: 16px; }
  .mode-card { min-height: 88px; padding: 14px; }
  .is-setup h2 { margin-top: 28px; }
  .is-setup .setup { margin-top: 32px; margin-bottom: auto; }
}
@media (max-width: 760px) {
  .game-layout { grid-template-columns: minmax(0, 1fr); }
  .play-panel { min-height: auto; padding: 8px; }
  .chess-board { width: min(100%, 92vw, 64vh); }
}
@media (prefers-reduced-motion: reduce) {
  .mode-card, .setup .action { transition: none; }
}
</style>