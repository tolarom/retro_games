<script setup lang="ts">
import { chessPieceImages } from './chessPieces'
import { computed, ref, watch } from 'vue'
import { createRekBoard, getRekLegalMoves, getRekWinner, playRekMove, type RekSide } from './rekGame'
import { useTicRoom, type RoomState } from './useTicRoom'

const emit = defineEmits<{ close: [message?: string] }>()
const board = ref(createRekBoard())
const turn = ref<RekSide>('X')
const forcedCapture = ref(false)
const called = ref(false)
const forfeitWinner = ref<RekSide | null>(null)
const selected = ref<number | null>(null)
const localStarted = ref(false)
const mode = ref<'local' | 'online' | null>(
  new URL(location.href).searchParams.has('room') ? 'online' : null,
)
const resultDialog = ref<HTMLDialogElement>()
const inviteInput = ref<HTMLInputElement | null>(null)
const opponentLeft = ref(false)
let lastGuestDepartures = 0
let lastVersion = -1

const winner = computed(() => forfeitWinner.value ?? getRekWinner(board.value))
const finished = computed(() => winner.value !== null)
const result = computed(() => `${winner.value === 'X' ? 'White' : 'Black'} wins by ${forfeitWinner.value ? 'forfeit' : 'capturing the king'}.`)
const legalMoves = computed(() => getRekLegalMoves(board.value, turn.value, forcedCapture.value))
const captures = computed(() => called.value ? getRekLegalMoves(board.value, turn.value, true, true) : [])
const destinations = computed(
  () => new Set(legalMoves.value.filter((move) => move.from === selected.value).map((move) => move.to)),
)
const flipped = computed(() => mode.value === 'online' && state.value?.you === 'O')
const boardOrder = computed(() =>
  Array.from({ length: 64 }, (_, index) => (flipped.value ? index ^ 7 : index ^ 56)),
)
const activeSide = computed(() => (mode.value === 'local' ? turn.value : state.value?.you))
const canMove = computed(() => {
  if (finished.value) return false
  if (mode.value === 'local') return true
  return (
    mode.value === 'online' &&
    !busy.value &&
    state.value?.ready === true &&
    state.value.marksReady &&
    state.value.you === turn.value
  )
})
const turnMessage = computed(() => {
  if (winner.value) return result.value
  if (mode.value === 'local')
    return `Local play — ${turn.value === 'X' ? 'White' : 'Black'} to move${called.value ? ' · Capture required' : ''}`
  if (!mode.value) return 'Choose a game mode to begin.'
  if (!state.value) return room.value ? 'Joining the room…' : 'Create a room and invite a friend.'
  if (!state.value.ready)
    return state.value.role === 'host' ? 'Waiting for an opponent…' : 'Waiting for the host…'
  if (!state.value.marksReady) return 'Both players choose a side to start.'
  if (state.value.you !== turn.value)
    return `Waiting for ${turn.value === 'X' ? 'White' : 'Black'}…`
  return `Your move — ${turn.value === 'X' ? 'White' : 'Black'}${called.value ? ' · Capture required' : ''}`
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
  rekMove,
  copy,
  leave: leaveRoom,
} = useTicRoom((data: RoomState) => {
  if (data.guestDepartures > lastGuestDepartures) opponentLeft.value = true
  lastGuestDepartures = data.guestDepartures
  if (data.version !== lastVersion) {
    selected.value = null
  }
  lastVersion = data.version
  const previousWinner = winner.value
  forfeitWinner.value = data.rekForfeitWinner
  called.value = data.rekCalled
  board.value = [...data.rekBoard]
  turn.value = data.turn
  forcedCapture.value = data.rekForcedCapture
  if (winner.value && !previousWinner) resultDialog.value?.showModal()
  if (!winner.value) resultDialog.value?.close()
}, 'rek')

function closeGame() {
  leaveRoom()
  emit('close')
}

function handleEscape(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('dialog[open]')) return
  closeGame()
}

function resetLocal() {
  forcedCapture.value = false
  called.value = false
  forfeitWinner.value = null
  board.value = createRekBoard()
  turn.value = 'X'
  selected.value = null
  opponentLeft.value = false
}

function startLocal() {
  mode.value = 'local'
  localStarted.value = true
  resetLocal()
}

function returnToModes() {
  if (room.value) return
  resultDialog.value?.close()
  resetLocal()
  localStarted.value = false
  mode.value = null
}

function startSelectedMode() {
  if (mode.value === 'local') startLocal()
  else if (mode.value === 'online')
    void connect(true)
}

function playMove(from: number, to: number) {
  if (called.value && !captures.value.some(move => move.from === from && move.to === to) &&
      !window.confirm('Rek was called. Playing this move forfeits the game. Forfeit?')) return
  if (mode.value === 'local') {
    const next = playRekMove(board.value, turn.value, from, to, forcedCapture.value, called.value)
    if (!next) return
    board.value = next.board
    called.value = next.called
    forfeitWinner.value = next.forfeited ? next.winner : null
    turn.value = next.turn
    if (next.winner) resultDialog.value?.showModal()
  } else if (mode.value === 'online') {
    void rekMove(from, to)
  }
  selected.value = null
}

function chooseSquare(index: number) {
  if (!canMove.value) return
  if (selected.value !== null && destinations.value.has(index)) {
    playMove(selected.value, index)
    return
  }
  if (board.value[index]?.side === activeSide.value) selected.value = index
  else selected.value = null
}

function rematch() {
  resultDialog.value?.close()
  selected.value = null
  if (mode.value === 'local') resetLocal()
  else void action('restart')
}

function pieceLabel(index: number) {
  const piece = board.value[index]
  const file = String.fromCharCode(97 + (index % 8))
  const rank = Math.floor(index / 8) + 1
  if (!piece) return `${file}${rank}, empty`
  return `${file}${rank}, ${piece.side === 'X' ? 'White' : 'Black'} ${piece.king ? 'king' : 'soldier'}`
}

watch(hostLeft, (left) => {
  if (left) {
    resultDialog.value?.close()
    emit('close', 'The host left the game. You have been returned to the arcade.')
  }
})
</script>

<template>
  <section class="rek-screen" :class="{ 'is-setup': !room && !localStarted }" aria-label="Rek game" @keydown.esc="handleEscape">
    <div class="toolbar">
      <button class="secondary" @click="closeGame">← Arcade</button>
    </div>
    <h2>Rek</h2>

    <section v-if="!room && !localStarted" class="setup">
      <p class="setup-kicker">Traditional Cambodian strategy game</p>
      <fieldset class="mode-options" :disabled="busy">
        <legend>How would you like to play?</legend>
        <label class="mode-card">
          <input v-model="mode" type="radio" value="local" name="rek-mode" />
          <span class="mode-symbol" aria-hidden="true">2P</span>
          <span class="mode-copy"><strong>Local play</strong><small>Two players, one device</small></span>
        </label>
        <label class="mode-card">
          <input v-model="mode" type="radio" value="online" name="rek-mode" />
          <span class="mode-symbol online-symbol" aria-hidden="true">↗</span>
          <span class="mode-copy"><strong>Play online</strong><small>Invite a friend to your game</small></span>
        </label>
      </fieldset>
      <template v-if="mode">
        <p class="setup-intro" aria-live="polite">
          {{ mode === 'online' ? 'Create a room, then share the invite link.' : 'Pass the device between players. White moves first.' }}
        </p>
        <button class="action" :disabled="busy" @click="startSelectedMode">
          {{ mode === 'online' ? (busy ? 'Creating room…' : 'Create online game') : 'Start local game' }}
        </button>
      </template>
      <p v-else class="setup-intro setup-placeholder">Select a mode to see how to get started.</p>
    </section>

    <div v-else class="game-layout">
      <section class="play-panel" aria-label="Rek board area">
        <p class="turn-message" role="status">{{ turnMessage }}</p>
        <div class="rek-board" role="grid" aria-label="Rek 8 by 8 board" :aria-disabled="!canMove">
          <button
            v-for="index in boardOrder"
            :key="index"
            class="square"
            :class="{
              dark: (index % 8 + Math.floor(index / 8)) % 2 === 1,
              selected: selected === index,
              'legal-target': destinations.has(index),
            }"
            :disabled="!canMove"
            :aria-label="pieceLabel(index)"
            role="gridcell"
            @click="chooseSquare(index)"
          >
            <img
              v-if="board[index]"
              class="piece"
              :src="chessPieceImages[board[index]?.side === 'X' ? 'w' : 'b'][board[index]?.king ? 'k' : 'p']"
              alt=""
              draggable="false"
            />
            <span v-if="index % 8 === 0" class="rank-label" aria-hidden="true">{{ Math.floor(index / 8) + 1 }}</span>
            <span v-if="Math.floor(index / 8) === 0" class="file-label" aria-hidden="true">{{ String.fromCharCode(97 + index % 8) }}</span>
          </button>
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
            <p class="room-help">White moves first. Pass the device between turns.</p>
          </template>
          <template v-else-if="state">
            <div class="room-status" :class="{ connected: state.ready }">
              <span aria-hidden="true" />
              <strong>{{ state.ready ? 'Opponent joined — ready to play' : state.role === 'host' ? 'Room created — waiting for your opponent' : 'Waiting for the host' }}</strong>
            </div>
            <p class="room-help">
              {{ state.ready ? 'Choose White or Black. White moves first.' : state.role === 'host' ? 'Share your invite link. You can resend it if your opponent leaves.' : 'Keep this page open while you wait for the host.' }}
            </p>
            <div v-if="state.role === 'host'" class="invite-row">
              <input ref="inviteInput" :value="invite" readonly aria-label="Game invite link" @focus="inviteInput?.select()" />
              <button class="secondary" @click="copy(inviteInput)">{{ copied ? 'Copied' : 'Copy link' }}</button>
            </div>
            <template v-if="state.ready && !finished">
              <p class="mark-prompt">
                {{ state.marksReady ? 'Both sides are set. White moves first.' : state.you ? `You chose ${state.you === 'X' ? 'White' : 'Black'}. Waiting for your opponent.` : 'Choose White or Black for this game.' }}
              </p>
              <div class="side-options" role="group" aria-label="Choose your side">
                <button
                  v-for="(side, index) in ['X', 'O'] as const"
                  :key="side"
                  class="side-option"
                  :class="{ selected: state.you === side }"
                  :aria-pressed="state.you === side"
                  :disabled="busy || (state.rekMoves > 0 && state.you !== side) || ((state.marks.host === side || state.marks.guest === side) && state.you !== side)"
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
          <p>Slide a piece along an open row or column. Land between two adjacent enemies on opposite sides to take both. Capture the king to win.</p>
          <p v-if="forcedCapture">In Min Rek Chanh, kings stay on their starting squares and only pairs can be captured. If a pair capture is available, you must take one or forfeit the game.</p>
          <p v-else>Surround a piece or connected group to capture it. Every horizontal and vertical exit must be blocked. Board edges count as walls.</p>
        </section>
        <p v-if="opponentLeft" class="departure-alert" role="alert">
          <span>Your opponent left. This game ended; share the invite link to play again.</span>
          <button class="secondary" @click="opponentLeft = false">Dismiss</button>
        </p>
      </aside>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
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
.rek-screen { box-sizing: border-box; width: 100%; min-height: 100dvh; padding: clamp(8px, 1.4vw, 16px); background: #f7f3e5; color: #263b32; }
.toolbar { display: flex; justify-content: space-between; gap: 10px; }
h2 { margin: 12px 0 16px; text-align: center; }
.setup { display: grid; gap: 18px; width: min(100%, 720px); margin: 18px auto 0; text-align: center; }
.is-setup { display: flex; flex-direction: column; }
.is-setup h2 { margin-top: clamp(26px, 6vh, 58px); font-size: clamp(34px, 4vw, 46px); }
.is-setup .setup { margin: auto; }
.setup-kicker { margin: 0; color: #647563; font: 700 12px/1.3 system-ui, sans-serif; letter-spacing: .16em; text-transform: uppercase; }
.mode-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin: 0; padding: 22px; border: 1px solid #9da88f; background: #f2f0e2; }
.mode-options legend { padding: 0 10px; font: 700 17px/1.4 system-ui, sans-serif; }
.mode-card { display: flex; align-items: center; gap: 14px; min-height: 100px; padding: 16px; border: 1px solid #aeb8a1; background: #eef0df; cursor: pointer; text-align: left; }
.mode-card:has(:checked) { background: #dce8cf; border-color: #536c59; box-shadow: inset 0 0 0 2px #536c59; }
.mode-card input { width: 18px; height: 18px; accent-color: #536c59; }
.mode-symbol { display: grid; width: 44px; height: 44px; flex: 0 0 44px; place-items: center; border: 1px solid #a3ad98; background: #faf7e9; font: 700 16px monospace; }
.online-symbol { font: 700 28px system-ui, sans-serif; }
.mode-copy strong, .mode-copy small { display: block; }
.mode-copy strong { font: 700 18px/1.3 system-ui, sans-serif; }
.mode-copy small { margin-top: 5px; color: #536454; font: 14px/1.4 system-ui, sans-serif; }
.setup-intro { width: min(100%, 600px); box-sizing: border-box; margin: 0 auto; padding: 14px 18px; border-left: 4px solid #78906f; background: #f0efdf; font: 15px/1.5 system-ui, sans-serif; text-align: left; }
.setup-placeholder { color: #536454; text-align: center; }
.action, .secondary, .side-option { padding: 8px 12px; border: 1px solid #334438; border-radius: 5px; background: #e8ebd9; color: #263b32; font-weight: bold; cursor: pointer; }
.action { background: #324e40; color: #fcf9e9; }
.setup .action { justify-self: center; min-width: min(100%, 310px); min-height: 50px; padding: 12px 22px; font: 700 16px/1.3 system-ui, sans-serif; }
button:focus-visible, input:focus-visible { outline: 3px solid #e08b48; outline-offset: 2px; }
button:disabled { cursor: not-allowed; opacity: .68; }
.game-layout { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(280px, .75fr); align-items: stretch; gap: 14px; margin-top: 12px; }
.play-panel, .game-sidebar { box-sizing: border-box; min-width: 0; border: 1px solid #c5c6b8; }
.play-panel { display: flex; min-height: min(70vh, 800px); flex-direction: column; align-items: center; justify-content: center; padding: clamp(10px, 1.4vw, 18px); background: #e9e9df; }
.turn-message { width: fit-content; max-width: 100%; margin: 10px auto; padding: 8px 14px; border: 1px solid #c9d4c3; border-radius: 999px; background: #e9efe3; font-weight: bold; text-align: center; }
.rek-board { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); grid-template-rows: repeat(8, minmax(0, 1fr)); width: min(100%, 620px, 68vh); aspect-ratio: 1; margin: 14px auto; border: 8px solid #282726; box-shadow: 0 3px 8px #263b3250; touch-action: manipulation; container-type: inline-size; }
.square { position: relative; display: grid; min-width: 0; min-height: 0; place-items: center; padding: 0; border: 0; }
.square:disabled { opacity: 1; }
.square { background: #f2e5d5; }
.square.dark { background: #777575; }
.square.selected { z-index: 1; box-shadow: inset 0 0 0 4px #e58b3b; }
.square.legal-target::after { position: absolute; width: 22%; aspect-ratio: 1; border-radius: 50%; background: #263b3270; content: ''; }
.square.legal-target:has(.piece)::after { width: 82%; border: 4px solid #263b3270; background: transparent; }
.piece { width: 84%; height: 84%; object-fit: contain; pointer-events: none; filter: drop-shadow(0 1px 1px #eeeeee75); }
.rank-label, .file-label { position: absolute; z-index: 2; color: #344536; font: bold clamp(8px, 1.5vw, 12px)/1 Arial, sans-serif; }
.rank-label { top: 3px; left: 3px; }
.file-label { right: 3px; bottom: 3px; }
.square.dark .rank-label, .square.dark .file-label { color: #f7f0dd; }
.game-sidebar { display: grid; align-content: start; gap: 12px; padding: clamp(12px, 1.5vw, 18px); background: #fffdf6; text-align: left; }
.online-room { text-align: center; }
.room-status { display: flex; justify-content: center; align-items: center; gap: 9px; width: fit-content; max-width: 100%; margin: 0 auto; padding: 9px 14px; border: 1px solid #d6cdb1; border-radius: 999px; background: #eeeadb; }
.room-status > span { width: 10px; height: 10px; border-radius: 50%; background: #ad6d36; }
.room-status.connected > span { background: #4e875d; box-shadow: 0 0 0 3px #4e875d2b; }
.room-help, .mark-prompt { margin: 10px auto; line-height: 1.45; }
.invite-row { display: flex; justify-content: center; gap: 8px; max-width: 580px; margin: 12px auto; }
.invite-row input { min-width: 0; flex: 1; padding: 7px; border: 1px solid #9aa18e; border-radius: 4px; background: #fffdf6; color: #263b32; }
.side-options { display: flex; justify-content: center; gap: 8px; }
.side-option.selected { background: #d3e2ce; outline: 2px solid #4e875d; }
.game-info { padding: 14px; border: 1px solid #c5cdbc; background: #f5f3e8; font: 15px/1.6 system-ui, sans-serif; }
.game-info h3 { margin: 0 0 10px; font: 700 20px/1.3 system-ui, sans-serif; }
.game-info p { margin: 0 0 12px; }
.game-info .info-tip { margin: 14px 0 0; padding-top: 12px; border-top: 1px solid #c7cdbc; color: #536454; }
.departure-alert { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 10px; margin: 12px auto; padding: 10px; border: 1px solid #d49b66; background: #fff0d3; }
.result-dialog { max-width: min(90vw, 420px); padding: 22px; border: 2px solid #334438; background: #f7f3e5; color: #263b32; text-align: center; }
.result-dialog::backdrop { background: #17241f88; }
.result-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
@media (max-width: 560px) { .mode-options { grid-template-columns: 1fr; padding: 16px; } .mode-card { min-height: 84px; padding: 12px; } .is-setup h2 { margin-top: 28px; } .is-setup .setup { margin-top: 30px; margin-bottom: auto; } }
@media (max-width: 760px) { .game-layout { grid-template-columns: minmax(0, 1fr); } .play-panel { min-height: auto; padding: 8px; } .rek-board { width: min(100%, 92vw, 64vh); border-width: 5px; } }
</style>
