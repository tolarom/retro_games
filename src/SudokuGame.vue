<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import {
  formatTime,
  loadBestScores,
  saveBestScore,
  type SudokuScore,
} from './sudokuScore'
const emit = defineEmits<{ close: [] }>()
const board = ref<HTMLDivElement>()
const clues = ref<number[]>([]),
  entries = ref<number[]>([]),
  selected = ref(0)
type Edit = { cell: number; value: number; notes: number[] }
const history = ref<Edit[]>([])
const notes = ref<number[][]>([])
const pencil = ref(false)
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const seeds = {
  Easy: '534070010600195300098300060850060403400853001703020006960007280007419005040080079',
  Medium: '530070000600195000098000060800060003400803001700020006060000280000419005000080079',
  Hard: '100007090030020008009600500005300900010080002600004000300000010040000007007000300',
} as const
type Difficulty = keyof typeof seeds
const difficulty = ref<Difficulty>('Medium')
const activeDifficulty = ref<Difficulty>('Medium')
const attempts = ref(0)
const elapsedMs = ref(0)
const bestScores = ref(loadBestScores())
const bestScore = computed(() => bestScores.value[activeDifficulty.value] ?? null)
let startedAt = 0
let timerActive = false
let timerInterval: ReturnType<typeof setInterval> | undefined
function stopTimer() {
  if (timerInterval) clearInterval(timerInterval)
  timerInterval = undefined
}
function startTimer() {
  stopTimer()
  startedAt = Date.now()
  timerActive = true
  elapsedMs.value = 0
  timerInterval = setInterval(() => {
    elapsedMs.value = Date.now() - startedAt
  }, 1000)
}
function finishPuzzle() {
  if (!timerActive) return
  elapsedMs.value = Date.now() - startedAt
  timerActive = false
  stopTimer()
  const score: SudokuScore = { timeMs: elapsedMs.value, attempts: attempts.value }
  const currentBest = bestScore.value
  if (!currentBest || score.timeMs < currentBest.timeMs) {
    bestScores.value = { ...bestScores.value, [activeDifficulty.value]: score }
    saveBestScore(activeDifficulty.value, score)
  }
}
function shuffled<T>(values: T[]) {
  const copy = [...values]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
}
// Permute whole bands, then rows within each band. The same operation works for columns.
function axis() {
  return shuffled([0, 1, 2]).flatMap((band) => shuffled([0, 1, 2]).map((row) => band * 3 + row))
}
function newPuzzle() {
  stopTimer()
  timerActive = false
  activeDifficulty.value = difficulty.value
  const seed = seeds[activeDifficulty.value]
  const labels = shuffled(digits),
    rows = axis(),
    cols = axis(),
    transpose = Math.random() < 0.5
  clues.value = rows.flatMap((r) =>
    cols.map((c) => labels[Number(seed[transpose ? c * 9 + r : r * 9 + c]) - 1] ?? 0),
  )
  history.value = []
  notes.value = Array.from({ length: 81 }, () => [])
  pencil.value = false
  entries.value = [...clues.value]
  attempts.value = 0
  selectCell(entries.value.indexOf(0))
  startTimer()
}
function peers(i: number, j: number) {
  const r = Math.floor(i / 9),
    s = Math.floor(j / 9)
  return (
    r === s ||
    i % 9 === j % 9 ||
    (Math.floor(r / 3) === Math.floor(s / 3) && Math.floor((i % 9) / 3) === Math.floor((j % 9) / 3))
  )
}
const conflicts = computed(() => {
  const bad = new Set<number>()
  entries.value.forEach((value, i) => {
    if (!value) return
    for (let j = 0; j < i; j++)
      if (entries.value[j] === value && peers(i, j)) {
        bad.add(i)
        bad.add(j)
      }
  })
  return bad
})
const won = computed(
  () => entries.value.length === 81 && entries.value.every(Boolean) && !conflicts.value.size,
)
watch(won, (solved) => {
  if (solved) finishPuzzle()
})
function selectCell(i: number) {
  selected.value = i
  nextTick(() => board.value?.querySelectorAll('button')[i]?.focus())
}
function enter(value: number) {
  const cell = selected.value
  if (won.value || clues.value[cell]) return
  const oldValue = entries.value[cell]!
  const oldNotes = notes.value[cell]!
  const writingNote = pencil.value && value !== 0
  if (writingNote && oldValue) return
  if (!writingNote && oldValue === value && !oldNotes.length) return
  history.value.push({ cell, value: oldValue, notes: oldNotes })
  if (writingNote) {
    notes.value[cell] = oldNotes.includes(value)
      ? oldNotes.filter((n) => n !== value)
      : [...oldNotes, value].sort((a, b) => a - b)
  } else {
    entries.value[cell] = value
    notes.value[cell] = []
    if (value !== 0 && value !== oldValue) attempts.value++
  }
  selectCell(cell)
}
function undo() {
  if (won.value) return
  const edit = history.value.pop()
  if (!edit) return
  entries.value[edit.cell] = edit.value
  notes.value[edit.cell] = edit.notes
  selectCell(edit.cell)
}
function toggleNotes() {
  if (won.value) return
  pencil.value = !pencil.value
  selectCell(selected.value)
}
function key(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    undo()
    return
  }
  if (e.key.toLowerCase() === 'n' && !e.repeat) {
    e.preventDefault()
    toggleNotes()
    return
  }
  const i = selected.value
  let target = i
  switch (e.key) {
    case 'ArrowLeft':
      if (i % 9 > 0) target--
      break
    case 'ArrowRight':
      if (i % 9 < 8) target++
      break
    case 'ArrowUp':
      target = Math.max(i % 9, i - 9)
      break
    case 'ArrowDown':
      target = Math.min(72 + (i % 9), i + 9)
      break
    case 'Backspace':
    case 'Delete':
    case '0':
      enter(0)
      break
    default:
      if (!/^[1-9]$/.test(e.key)) return
      enter(Number(e.key))
  }
  e.preventDefault()
  if (i !== target) selectCell(target)
}
onUnmounted(stopTimer)
</script>
<template>
  <section
    class="game-screen"
    :class="{ 'is-ready': !entries.length }"
    aria-label="Sudoku game"
    @keydown.esc="emit('close')"
  >
    <div class="bar">
      <button class="close" @click="emit('close')">← Arcade</button>
      <h2>
        Sudoku <small v-if="entries.length">{{ activeDifficulty }}</small>
      </h2>
    </div>
    <div v-if="!entries.length" class="setup-content">
      <p class="setup-kicker">A fresh puzzle is waiting</p>
      <p class="instructions">
        Use 1–9 once in every row, column, and 3×3 box. Select a square, then type or tap a number.
      </p>
      <label class="difficulty difficulty-setup">
        Difficulty
        <select v-model="difficulty">
          <option v-for="(_, name) in seeds" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <div class="ready">
        <button class="action" @click="newPuzzle">Start game</button>
      </div>
    </div>
    <div v-else class="game-layout">
      <section class="play-panel" aria-label="Sudoku board area">
        <div class="board" ref="board" role="group" aria-label="Sudoku board" @keydown="key">
        <button
          v-for="(n, i) in entries"
          :key="i"
          :class="{
            given: clues[i],
            related: peers(i, selected),
            same: n && n === entries[selected],
            active: i === selected,
            bad: conflicts.has(i),
            vertical: i % 3 === 2 && i % 9 !== 8,
            horizontal: Math.floor(i / 9) % 3 === 2 && i < 72,
          }"
          :tabindex="i === selected ? 0 : -1"
          :aria-label="
            'Row ' +
            (Math.floor(i / 9) + 1) +
            ', column ' +
            ((i % 9) + 1) +
            ', ' +
            (n || (notes[i]?.length ? 'notes ' + notes[i]?.join(', ') : 'empty')) +
            (clues[i] ? ', clue' : '') +
            (conflicts.has(i) ? ', duplicate' : '')
          "
          @click="selectCell(i)"
        >
          <span v-if="n">{{ n }}</span>
          <span v-else-if="notes[i]?.length" class="candidates" aria-hidden="true"
            ><i v-for="digit in digits" :key="digit">{{
              notes[i]?.includes(digit) ? digit : ''
            }}</i></span
          >
        </button>
      </div>
      </section>
      <aside class="game-sidebar">
        <section class="game-info">
          <h3>How to play</h3>
          <p>Fill each row, column, and 3×3 box with the digits 1–9. Select a square, then type or tap a number.</p>
        </section>
        <label class="difficulty">
          Next puzzle difficulty
          <select v-model="difficulty">
            <option v-for="(_, name) in seeds" :key="name" :value="name">{{ name }}</option>
          </select>
        </label>
        <div class="score" role="group" aria-label="Sudoku score">
          <span>Attempts: <strong>{{ attempts }}</strong></span>
          <span>Time: <strong>{{ formatTime(elapsedMs) }}</strong></span>
          <span class="record">
            Best {{ activeDifficulty }}:
            <strong v-if="bestScore"
              >{{ formatTime(bestScore.timeMs) }} · {{ bestScore.attempts }} attempts</strong
            >
            <strong v-else>No record yet</strong>
          </span>
        </div>
        <div class="pad" aria-label="Number pad">
          <button v-for="n in digits" :key="n" :disabled="won || !!clues[selected]" @click="enter(n)">
            {{ n }}
          </button>
        </div>
        <div class="tools">
          <button @click="undo" :disabled="!history.length" title="Undo (Ctrl or Command + Z)">
            ↶ Undo
          </button>
          <button
            @click="toggleNotes"
            :disabled="won"
            :aria-pressed="pencil"
            title="Toggle pencil notes (N)"
          >
            Notes {{ pencil ? 'on' : 'off' }}
          </button>
          <button @click="enter(0)" :disabled="won || !!clues[selected]">Erase</button>
        </div>
        <div class="foot">
          <span role="status">{{
            won
              ? 'Puzzle solved!'
              : conflicts.size
                ? 'Check the highlighted duplicates.'
                : entries.filter(Boolean).length + ' / 81 filled'
          }}</span>
          <button @click="newPuzzle">New puzzle</button>
        </div>
      </aside>
    </div>
  </section>
</template>
<style scoped>
.difficulty {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0 auto 12px;
  font-weight: bold;
}
.difficulty select {
  border: 1px solid #40594b;
  background: #e5ecd8;
  padding: 6px 12px;
}
.score {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 18px;
  margin: 0 0 12px;
  padding: 8px;
  border: 1px solid #afb6a6;
  background: #e8eadb;
  font-size: 14px;
}
.score .record {
  flex-basis: 100%;
  text-align: center;
}
.bar h2 small {
  vertical-align: middle;
  font-size: 12px;
  letter-spacing: 0;
}
.game-screen {
  box-sizing: border-box;
  width: 100%;
  min-height: 100dvh;
  margin: 0;
  padding: clamp(8px, 1.4vw, 16px);
  color: #273b34;
  background: #f8f5e9;
}
.game-screen.is-ready {
  display: flex;
  flex-direction: column;
}
.setup-content {
  display: grid;
  gap: 14px;
  width: min(100%, 720px);
  margin: auto;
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
  margin: 0;
  font: inherit;
}
.game-sidebar .difficulty {
  justify-content: space-between;
  margin: 0;
}
.game-sidebar .score {
  justify-content: space-between;
  margin: 0;
  text-align: center;
}
.game-sidebar .pad {
  width: 100%;
  margin: 0;
}
.game-sidebar .foot {
  margin: 0;
}
.setup-kicker {
  margin: clamp(24px, 6vh, 58px) 0 0;
  color: #647563;
  font: 700 12px/1.3 system-ui, sans-serif;
  letter-spacing: 0.16em;
  text-align: center;
  text-transform: uppercase;
}
.instructions {
  max-width: 650px;
  margin: 12px auto 18px;
  color: #42584a;
  font: 15px/1.6 system-ui, sans-serif;
  text-align: center;
}
.difficulty-setup {
  box-sizing: border-box;
  justify-content: space-between;
  width: min(100%, 620px);
  margin: 0 auto 12px;
  padding: 14px 18px;
  border-left: 4px solid #78906f;
  background: #f0efdf;
  font: 700 15px/1.4 system-ui, sans-serif;
}
.difficulty select {
  min-width: 130px;
  min-height: 42px;
  color: #263b32;
  font: 700 15px/1.3 system-ui, sans-serif;
}
.difficulty select:focus-visible,
.ready .action:focus-visible,
.bar button:focus-visible,
.pad button:focus-visible,
.foot button:focus-visible,
.tools button:focus-visible {
  outline: 3px solid #b57938;
  outline-offset: 3px;
}
.bar,
.foot,
.pad {
  display: flex;
  align-items: center;
  gap: 6px;
}
.bar,
.foot {
  justify-content: space-between;
}
.bar {
  height: auto;
  margin: 0;
  padding: 0;
}
.bar h2 {
  margin: 0;
  font-size: 30px;
}
.bar button,
.pad button,
.foot button {
  background: #e5ecd8;
  border: 1px solid #40594b;
  padding: 8px;
  font-weight: bold;
}
p {
  margin: 12px 0;
}
.ready {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: min(100%, 680px);
  min-height: 280px;
  margin: auto auto 12px;
  padding: clamp(20px, 4vw, 36px);
  border: 1px solid #b5c1a8;
  background: #f2f0e2;
}
.ready .action {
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
.ready .action:hover {
  background: #263f34;
  transform: translateY(-1px);
}
@media (max-width: 560px) {
  .difficulty-setup {
    justify-content: center;
  }
  .ready {
    min-height: 220px;
  }
  .setup-kicker {
    margin-top: 28px;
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
  .game-sidebar .pad {
    width: min(100%, 56vh);
    justify-self: center;
  }
}
@media (prefers-reduced-motion: reduce) {
  .ready .action {
    transition: none;
  }
}
.board {
  display: grid;
  grid-template: repeat(9, 1fr) / repeat(9, 1fr);
  width: min(100%, 92vw, 64dvh);
  margin: auto;
  aspect-ratio: 1;
  border: 2px solid #375040;
}
.board button {
  min-width: 0;
  min-height: 0;
  line-height: 1;
  padding: 0;
  border: 0;
  border-right: 1px solid #afb6a6;
  border-bottom: 1px solid #afb6a6;
  background: #fffdf4;
  color: #246f7e;
  font: 600 clamp(16px, 3.4vmin, 28px) monospace;
}
.board .given {
  color: #304338;
  background: #e8eadb;
  font-weight: 900;
}
.board .related {
  background: #e2eddf;
}
.board .same {
  background: #c1d8b4;
  color: #203e30;
}
.candidates {
  display: grid;
  grid-template: repeat(3, 1fr) / repeat(3, 1fr);
  height: 100%;
  pointer-events: none;
}
.candidates i {
  align-self: center;
  font: 600 clamp(7px, 1.45vmin, 12px) monospace;
  color: #476451;
}
.tools {
  display: flex;
  justify-content: center;
  gap: 6px;
  margin-bottom: 12px;
}
.tools button {
  min-height: 36px;
  padding: 6px 12px;
  background: #f7f5e9;
  border: 1px solid #768b78;
  font-weight: bold;
}
.tools [aria-pressed='true'] {
  background: #375746;
  color: white;
}
.board .bad {
  background: #f7c4b3;
  color: #7e3328;
}
.board .active {
  outline: 3px solid #527e68;
  outline-offset: -3px;
}
.board .vertical {
  border-right: 2px solid #375040;
}
.board .horizontal {
  border-bottom: 2px solid #375040;
}
.pad {
  justify-content: center;
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  width: min(100%, 56dvh);
  margin: 10px auto 8px;
}
.pad button {
  min-width: 0;
  min-height: 40px;
  padding: 4px;
}
.foot span {
  font-weight: bold;
  font-size: 14px;
}
</style>
