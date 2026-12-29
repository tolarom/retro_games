<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useTicRoom } from './useTicRoom'
type Mark = 'X' | 'O'
const marks: Mark[] = ['X', 'O']
const emit = defineEmits<{ close: [message?: string] }>()
const resultDialog = ref<HTMLDialogElement>()
const boardElement = ref<HTMLDivElement>()
const cells = ref<(Mark | null)[]>(Array(9).fill(null))
const turn = ref<Mark>('X')
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const
const win = computed(() =>
  lines.find(
    ([a, b, c]) =>
      cells.value[a] && cells.value[a] === cells.value[b] && cells.value[b] === cells.value[c],
  ),
)
const finished = computed(() => Boolean(win.value) || cells.value.every(Boolean))
const message = computed(() =>
  win.value
    ? cells.value[win.value[0]] + ' wins!'
    : finished.value
      ? 'Draw!'
      : turn.value + ' to play',
)
const mode = ref<'local' | 'online'>()
const localStarted = ref(false)
const opponentLeft = ref(false)
let lastGuestDepartures = 0
async function startRound() {
  if (!mode.value) return
  if (mode.value === 'online') await connect(true)
  else localStarted.value = true
}
const inviteInput = ref<HTMLInputElement | null>(null)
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
} = useTicRoom((data) => {
  if (data.guestDepartures > lastGuestDepartures) opponentLeft.value = true
  lastGuestDepartures = data.guestDepartures
  const wasFinished = finished.value
  cells.value = [...data.board]
  turn.value = data.turn
  if (finished.value && !wasFinished) resultDialog.value?.showModal()
  if (!finished.value) resultDialog.value?.close()
})
function closeGame() {
  leaveRoom()
  emit('close')
}
watch(hostLeft, (left) => {
  if (left) {
    resultDialog.value?.close()
    emit('close', 'The host left the game. You have been returned to the arcade.')
  }
})
const canMove = computed(
  () =>
    !busy.value &&
    (localStarted.value ||
      (state.value?.ready && state.value.marksReady && state.value.you === turn.value)),
)
function move(i: number) {
  if (!canMove.value) return
  if (room.value) {
    if (!finished.value && !cells.value[i]) void action('move', i)
    return
  }
  if (finished.value || cells.value[i]) return
  cells.value[i] = turn.value
  turn.value = turn.value === 'X' ? 'O' : 'X'
  if (finished.value) resultDialog.value?.showModal()
}
function rematch() {
  if (room.value) {
    void action('restart')
    return
  }
  resultDialog.value?.close()
  cells.value = Array(9).fill(null)
  turn.value = 'X'
  boardElement.value?.querySelector<HTMLButtonElement>('button')?.focus()
}
function handleEscape(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('dialog[open]')) return
  closeGame()
}
</script>
<template>
  <section
    class="game-screen"
    :class="{ 'is-setup': !room && !localStarted }"
    aria-label="Tic Tac Toe game"
    @keydown.esc="handleEscape"
  >
    <div class="toolbar">
      <button class="close" @click="closeGame">← Arcade</button>
    </div>
    <h2>Tic Tac Toe</h2>
    <section v-if="!room && !localStarted" class="setup">
      <p class="setup-kicker">A classic game for two</p>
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
          {{
            mode === 'online'
              ? 'Create a room, invite your opponent, then both choose a mark.'
              : 'Pass the device between players. X takes the first turn.'
          }}
        </p>
        <button class="action" :disabled="busy" @click="startRound">
          {{ mode === 'online' ? 'Create online game' : 'Start local game' }}
        </button>
      </template>
      <p v-else class="setup-intro setup-placeholder">Select a mode to see how to get started.</p>
    </section>
    <div v-else class="game-layout">
      <section class="play-panel" aria-label="Tic Tac Toe board">
        <p class="turn-message" role="status" aria-live="polite">
          {{
            room
              ? !state?.ready
                ? state
                  ? state.role === 'host'
                    ? 'Waiting for an opponent...'
                    : 'Waiting for the host...'
                  : 'X takes the first turn.'
                : !state.marksReady
                  ? state.you
                    ? 'You chose ' + state.you + '. Waiting for your opponent to choose.'
                    : 'Choose a mark to start the game.'
                  : message
              : localStarted && !finished
                ? 'Player ' + (turn === 'X' ? '1' : '2') + ' - ' + message
                : message
          }}
        </p>
        <div
          ref="boardElement"
          v-if="localStarted || (state?.ready && state.marksReady)"
          class="board"
          role="group"
          aria-label="Playing board"
        >
          <button
            v-for="(cell, i) in cells"
            :key="i"
            :aria-label="
              'Row ' + (Math.floor(i / 3) + 1) + ', column ' + ((i % 3) + 1) + ', ' + (cell || 'empty')
            "
            :aria-disabled="!!cell || finished || !canMove"
            :class="{ win: win?.some((index) => index === i), circle: cell === 'O' }"
            @click="move(i)"
          >
            {{ cell }}
          </button>
        </div>
        <div v-else class="board-placeholder" role="status">
          <strong>Your board will appear here</strong>
          <span>Once both players are connected and have chosen their marks, the round can begin.</span>
        </div>
      </section>
      <aside class="game-sidebar">
        <div class="sidebar-actions">
          <button
            v-if="localStarted || state?.ready"
            class="secondary"
            :disabled="busy"
            @click="rematch"
          >
            Restart game
          </button>
        </div>
        <section v-if="room" class="online-room">
          <template v-if="state">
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
              /><button class="secondary" @click="copy(inviteInput)">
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
                    cells.some(Boolean) ||
                    ((state.marks.host === mark || state.marks.guest === mark) && state.you !== mark)
                  "
                  @click="chooseMark(mark)"
                >
                  Choose {{ mark }}
                </button>
              </div>
            </template>
          </template>
          <button v-else class="action" :disabled="busy" @click="connect(false)">
            Join game
          </button>
        </section>
        <section v-else class="game-info">
          <h3>How to play</h3>
          <p>Take turns placing X and O. Be the first player to make a line of three horizontally, vertically, or diagonally.</p>
          <p class="info-tip">X takes the first turn. Restart any time to begin a fresh round.</p>
        </section>
        <p v-if="opponentLeft" class="departure-alert" role="alert">
          <span>Your opponent left. This round ended; share the invite link to play again.</span>
          <button class="secondary" @click="opponentLeft = false">Dismiss</button>
        </p>
      </aside>
    </div>
    <p v-if="error && !room && !localStarted" role="alert">{{ error }}</p>
  </section>
  <dialog ref="resultDialog" class="result" aria-labelledby="round-result">
    <h2 id="round-result">{{ message }}</h2>
    <div class="result-actions">
      <button class="action" autofocus @click="rematch">Play again</button>
      <button class="secondary" @click="resultDialog?.close()">View board</button>
    </div>
  </dialog>
</template>
<style scoped>
.sidebar-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.sidebar-actions:empty { display: none; }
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
@media (prefers-reduced-motion: reduce) {
  .mode-card,
  .setup .action {
    transition: none;
  }
}

.online-room,
.online-button {
  width: min(100%, 420px);
  margin: 16px auto;
  padding: 14px;
  border: 1px solid #9da88f;
  background: #f0efdf;
}
.game-sidebar .online-room {
  width: auto;
  margin: 0;
}
.online-room label {
  display: block;
  font-size: 14px;
  margin: 6px;
}
.room-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  font: 16px/1.35 system-ui, sans-serif;
}
.room-status > span {
  width: 10px;
  height: 10px;
  flex: 0 0 10px;
  border-radius: 50%;
  background: #ad6d36;
}
.room-status.connected > span {
  background: #4e875d;
  box-shadow: 0 0 0 3px #4e875d2b;
}
.room-help {
  margin: 8px 0;
  font: 14px/1.45 system-ui, sans-serif;
}
.invite-row {
  display: flex;
  justify-content: center;
  gap: 4px;
  margin: 8px 0;
}
.invite-row input {
  min-width: 0;
  width: 70%;
  padding: 5px;
}
.invite-row .secondary {
  white-space: nowrap;
}
.departure-alert {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid #ad6d36;
  background: #fff0d9;
  font: 14px/1.4 system-ui, sans-serif;
}
.mark-prompt {
  margin: 14px 0 8px;
  font: 14px/1.45 system-ui, sans-serif;
}
.mark-options {
  display: flex;
  justify-content: center;
  gap: 10px;
}
.mark-option {
  min-width: 112px;
  padding: 9px 14px;
  border: 1px solid #536c59;
  background: #e6ebd6;
  color: #2f4439;
  font-weight: bold;
  cursor: pointer;
}
.mark-option.selected {
  background: #d3e4c3;
  box-shadow: inset 0 0 0 2px #536c59;
}
.mark-option:disabled {
  cursor: default;
  opacity: 0.72;
}
.board [aria-disabled='true'] {
  cursor: default;
}

.game-screen {
  box-sizing: border-box;
  width: 100%;
  min-height: 100dvh;
  margin: 0;
  padding: clamp(8px, 1.4vw, 16px);
  background: #faf7e9;
  color: #2f4439;
  text-align: center;
}
.game-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(280px, 0.75fr);
  align-items: stretch;
  gap: clamp(10px, 1.4vw, 16px);
  margin-top: 12px;
}
.play-panel,
.game-sidebar,
.game-info {
  box-sizing: border-box;
  border: 1px solid #c5c6b8;
}
.play-panel {
  display: flex;
  min-width: 0;
  min-height: min(68vh, 720px);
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
  min-width: 0;
  padding: clamp(12px, 1.5vw, 18px);
  background: #fffdf6;
  text-align: left;
}
.game-info {
  padding: 14px;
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
.turn-message {
  margin: 0 0 18px;
  padding: 10px 16px;
  border: 1px solid #c9d4c3;
  background: #f7f8ee;
  color: #2f4439;
  font: 700 17px/1.4 monospace;
}
.board-placeholder {
  display: grid;
  gap: 10px;
  width: min(100%, 480px);
  aspect-ratio: 1;
  align-content: center;
  justify-items: center;
  padding: 24px;
  border: 2px dashed #9ca895;
  background: #f5efdd;
  color: #536454;
  font: 15px/1.5 system-ui, sans-serif;
}
.board-placeholder strong {
  color: #2f4439;
  font-size: 19px;
}
.result::backdrop {
  background: #182e28df;
}
.toolbar,
.result-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.result {
  width: min(320px, 90vw);
  padding: 20px;
  border: 2px solid #34483a;
  background: #faf7e9;
  color: #2f4439;
  text-align: center;
}
.result-actions {
  justify-content: center;
  margin-top: 16px;
}
.close,
.secondary {
  display: block;
  background: #e6ebd6;
  border: 1px solid #536c59;
  padding: 7px 12px;
}
h2 {
  font-size: 32px;
  margin: 12px 0 4px;
}
p {
  font: bold 17px monospace;
  margin: 0 0 12px;
}
.board {
  width: min(100%, 58dvh, 640px);
  aspect-ratio: 1;
  margin: auto;
  display: grid;
  grid-template: repeat(3, 1fr) / repeat(3, 1fr);
  gap: 4px;
  background: #456054;
  border: 4px solid #456054;
}
.board button {
  background: #f5efdd;
  border: 0;
  color: #305d57;
  font: bold clamp(24px, 9vmin, 68px) monospace;
}
.board button.circle {
  color: #a35040;
}
.board button.win {
  background: #cedeb0;
}
.board button:focus-visible {
  outline: 3px solid #b57938;
  outline-offset: -4px;
}
@media (max-width: 760px) {
  .game-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .play-panel {
    min-height: auto;
    padding: 8px;
  }
  .board {
    width: min(100%, 78vw, 64dvh);
  }
}
</style>

