<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
const props = defineProps<{ id: 'glow' | 'tide' | string; title: string }>()
const emit = defineEmits<{ close: [] }>()
const tide = props.id === 'tide'
const field = ref<HTMLElement>()
const status = ref<'Ready' | 'Playing' | 'Game over' | 'Time up'>('Ready')
const score = ref(0),
  remaining = ref(30),
  target = ref(4)
const bestKey = 'pocket-arcade:best:' + props.id
function readBest(): number {
  try {
    const value = Number(localStorage.getItem(bestKey))
    return Number.isSafeInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}
const best = ref(readBest())
function awardPoint() {
  score.value++
  if (score.value <= best.value) return
  const saved = readBest()
  best.value = Math.max(saved, score.value)
  if (score.value > saved) {
    try {
      localStorage.setItem(bestKey, String(best.value))
    } catch {
      /* Keep the in-game best when storage is unavailable. */
    }
  }
}
const ballX = ref(50),
  ballY = ref(28),
  paddle = ref(50)
let vx = 2,
  vy = 3,
  deadline = 0,
  nextFlash = 0,
  timer: ReturnType<typeof setInterval>
const held = new Set<string>()
function flash() {
  target.value = (target.value + 1 + Math.floor(Math.random() * 8)) % 9
  nextFlash = performance.now() + 1000
}
function hit(n: number) {
  if (status.value !== 'Playing' || n !== target.value) return
  if (performance.now() >= deadline) {
    end('Time up')
    return
  }
  awardPoint()
  flash()
}
function end(result: 'Game over' | 'Time up') {
  clearInterval(timer)
  held.clear()
  status.value = result
}
function tick() {
  if (!tide) {
    const now = performance.now()
    remaining.value = Math.max(0, Math.ceil((deadline - now) / 1000))
    if (!remaining.value) end('Time up')
    else if (now >= nextFlash) flash()
    return
  }
  paddle.value = clamp(
    paddle.value + (Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'))) * 5,
    12,
    88,
  )
  ballX.value += vx
  if (ballX.value <= 2 || ballX.value >= 98) {
    vx = -vx
    ballX.value = clamp(ballX.value, 2, 98)
  }
  const oldY = ballY.value
  ballY.value += vy
  if (ballY.value <= 2) {
    vy = Math.abs(vy)
    ballY.value = 2
  }
  if (vy > 0 && oldY < 87 && ballY.value >= 87 && Math.abs(ballX.value - paddle.value) <= 13) {
    vy = -Math.min(5, Math.abs(vy) + 0.14)
    vx = clamp(vx + (ballX.value - paddle.value) * 0.13, -5, 5)
    ballY.value = 87
    awardPoint()
  }
  if (ballY.value >= 100) end('Game over')
}
function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}
function start() {
  clearInterval(timer)
  held.clear()
  score.value = 0
  status.value = 'Playing'
  remaining.value = 30
  deadline = performance.now() + 30000
  flash()
  ballX.value = 50
  ballY.value = 28
  paddle.value = 50
  vx = Math.random() < 0.5 ? -2 : 2
  vy = 3
  timer = setInterval(tick, 1000 / 12)
  field.value?.focus()
}
function steer(e: PointerEvent) {
  if (!tide || status.value !== 'Playing') return
  const bounds = field.value!.getBoundingClientRect()
  paddle.value = clamp(((e.clientX - bounds.left) * 100) / bounds.width, 12, 88)
}
function key(e: KeyboardEvent) {
  if (status.value !== 'Playing') return
  if (tide && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    held.add(e.key)
  }
  if (!tide && !e.repeat && /^[1-9]$/.test(e.key)) hit(Number(e.key) - 1)
}
function release(e: KeyboardEvent) {
  held.delete(e.key)
}
function blur() {
  held.clear()
}
onMounted(() => {
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', release)
  window.addEventListener('blur', blur)
})
onUnmounted(() => {
  clearInterval(timer)
  window.removeEventListener('keydown', key)
  window.removeEventListener('keyup', release)
  window.removeEventListener('blur', blur)
})
</script>
<template>
  <section
    class="game-screen"
    :class="{ 'is-ready': status !== 'Playing' }"
    :aria-label="title + ' game'"
    @keydown.esc="emit('close')"
  >
    <div class="toolbar">
      <button class="close" @click="emit('close')">← Arcade</button>
    </div>
    <h2>{{ title }}</h2>
    <div class="game-layout">
      <section class="play-panel" aria-label="Game play area">
        <div
          ref="field"
          tabindex="-1"
          class="field"
          :class="id"
          @pointerdown="steer"
          @pointermove="steer"
        >
          <template v-if="tide"
            ><i class="ball" :style="{ left: ballX + '%', top: ballY + '%' }" /><i
              class="paddle"
              :style="{ left: paddle + '%' }"
          /></template>
          <div v-else class="holes">
            <button
              v-for="n in 9"
              :key="n"
              :disabled="status !== 'Playing'"
              :class="{ lit: target === n - 1 && status === 'Playing' }"
              @click="hit(n - 1)"
              :aria-label="'Spot ' + n + (target === n - 1 ? ' glowing' : '')"
            >
              {{ n }}<i aria-hidden="true" />
            </button>
          </div>
          <div v-if="status !== 'Playing'" class="overlay">
            <div>
              <p class="overlay-kicker">{{ status === 'Ready' ? 'Ready when you are' : 'Round complete' }}</p>
              <h3>{{ status === 'Ready' ? title : status }}</h3>
              <p v-if="status !== 'Ready'">
                Final score <strong>{{ score }}</strong>
              </p>
              <button class="action" @click="start">
                {{ status === 'Ready' ? 'Start game' : 'Play again' }}
              </button>
            </div>
          </div>
        </div>
      </section>
      <aside class="game-sidebar">
        <section class="game-info">
          <h3>How to play</h3>
          <p>
            {{
              tide
                ? 'Move the paddle with the arrow keys or drag across the water. Each return earns a point.'
                : 'Tap the glowing firefly or press its number. Catch as many as you can in 30 seconds.'
            }}
          </p>
        </section>
        <section class="score-panel" aria-label="Game score">
          <h3>Round stats</h3>
          <div class="score-row"><span>Score</span><strong>{{ score }}</strong></div>
          <div class="score-row"><span>Personal best</span><strong>{{ best }}</strong></div>
          <div v-if="!tide" class="score-row"><span>Time left</span><strong>{{ remaining }}s</strong></div>
          <div class="score-row"><span>Round</span><strong>{{ status }}</strong></div>
        </section>
        <p class="info-tip">
          {{ tide ? 'The pearl bounces faster after each successful return.' : 'You have 30 seconds to build your best score.' }}
        </p>
      </aside>
    </div>
  </section>
</template>
<style scoped>
.game-screen {
  box-sizing: border-box;
  width: 100%;
  min-height: 100dvh;
  margin: 0;
  padding: clamp(8px, 1.4vw, 16px);
  background: #f8f5e9;
  color: #273b34;
  display: flex;
  flex-direction: column;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.toolbar .close {
  margin-right: auto;
  background: #e6ead8;
  border: 1px solid;
  padding: 8px 12px;
}
.toolbar b {
  padding: 8px 11px;
  border: 1px solid #b5c1a8;
  background: #f0efdf;
  font: 700 15px monospace;
}
.game-layout {
  display: grid;
  flex: 1;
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
  padding: clamp(10px, 1.4vw, 18px);
  background: #e9e9df;
}
.game-sidebar {
  display: grid;
  align-content: start;
  gap: 12px;
  padding: clamp(12px, 1.5vw, 18px);
  background: #fffdf6;
}
.game-info,
.score-panel {
  padding: 14px;
  border: 1px solid #c5cdbc;
  background: #f5f3e8;
  font: 15px/1.6 system-ui, sans-serif;
}
.game-info h3,
.score-panel h3 {
  margin: 0 0 10px;
  font: 700 20px/1.3 system-ui, sans-serif;
}
.game-info p {
  margin: 0;
  font: inherit;
}
.score-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid #d5d8ca;
}
.score-row:first-of-type {
  border-top: 0;
}
.info-tip {
  margin: 0;
  padding: 14px 16px;
  border-left: 4px solid #78906f;
  background: #f0efdf;
  color: #536454;
  font: 14px/1.5 system-ui, sans-serif;
}
h2 {
  font-size: clamp(28px, 4vw, 42px);
  margin: 12px 0 3px;
}
.field {
  position: relative;
  flex: 1;
  min-height: 175px;
  overflow: hidden;
  border: 3px solid #34473f;
  margin-top: 12px;
}
.play-panel .field {
  width: 100%;
  min-height: min(70vh, 760px);
  margin-top: 0;
}
.is-ready .field {
  min-height: 260px;
}
.tide {
  background: repeating-linear-gradient(175deg, #76afb5 0 3px, #6ba6b0 4px 45px);
  touch-action: none;
}
.ball,
.paddle {
  position: absolute;
  transform: translate(-50%, -50%);
  background: #ffecb8;
  box-shadow: 3px 3px #49676b;
}
.ball {
  width: 3%;
  aspect-ratio: 1;
  border-radius: 35%;
}
.paddle {
  top: 90%;
  width: 24%;
  height: 4%;
  background: #efb980;
  border: 2px solid #6c6258;
}
.glow {
  background: #455f65;
  display: grid;
  place-items: center;
}
.holes {
  width: min(100%, 70vh);
  height: 95%;
  max-height: 600px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 8px;
  padding: 10px;
}
.holes button {
  position: relative;
  background: #354e51;
  color: #a8beb2;
  border: 2px solid #769386;
  text-align: left;
  display: flex;
  align-items: flex-start;
  padding: 8px;
  font: bold 16px monospace;
}
.holes button.lit {
  background: #697858;
  border-color: #f3d984;
}
.lit i {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 16px;
  height: 20px;
  transform: translate(-50%, -50%);
  background: #ffde7b;
  border-top: 6px solid #3c4642;
  box-shadow: 0 0 16px #ffda689c;
}
.lit i:before,
.lit i:after {
  content: '';
  position: absolute;
  top: -8px;
  width: 11px;
  height: 9px;
  background: #c4ddd0;
}
.lit i:before {
  left: -10px;
}
.lit i:after {
  right: -10px;
}
.overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: #203834a1;
}
.overlay > div {
  box-sizing: border-box;
  width: min(100%, 430px);
  margin: 12px;
  text-align: center;
  background: #faf5e5;
  padding: clamp(20px, 4vw, 32px);
  border: 3px solid #34473f;
  box-shadow: 4px 4px #829477;
}
.overlay-kicker {
  margin: 0 0 8px;
  color: #647563;
  font: 700 12px/1.3 system-ui, sans-serif;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.overlay h3 {
  margin: 0 0 10px;
  font-size: clamp(24px, 5vw, 32px);
}
.overlay p {
  margin-bottom: 12px;
}
.overlay .action {
  min-width: min(100%, 250px);
  min-height: 48px;
  padding: 11px 20px;
  border: 1px solid #263b32;
  background: #324e40;
  color: #fcf9e9;
  font: 700 16px/1.3 system-ui, sans-serif;
  cursor: pointer;
}
.overlay .action:focus-visible,
.toolbar button:focus-visible {
  outline: 3px solid #b57938;
  outline-offset: 3px;
}
@media (max-width: 560px) {
  .toolbar {
    gap: 8px;
  }
  .toolbar b {
    padding: 7px 8px;
    font-size: 13px;
  }
  .field {
    min-height: 150px;
  }
  .is-ready .field {
    min-height: 220px;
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
  .play-panel .field {
    min-height: 62vh;
  }
}
</style>
