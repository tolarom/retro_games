<script setup lang="ts">
import { ref } from 'vue'
const props = defineProps<{
  id: string
  title: string
  description: string
  instructions: string[]
}>()
const cards = props.id.startsWith('cards-')
const collection = props.id.startsWith('puzzle-')
const emit = defineEmits<{ close: [] }>()
const frame = ref<HTMLIFrameElement>()
const gameUrl =
  import.meta.env.BASE_URL +
  (cards
    ? 'games/solitairey/index.html?game=' + encodeURIComponent(props.id.slice(6))
    : collection
      ? 'games/tatham/js/' + props.id.slice(7) + '.html'
      : 'games/2048/index.html')
const licenseUrl = import.meta.env.BASE_URL +
  (cards ? 'games/solitairey/LICENSE.txt' : collection ? 'games/tatham/doc/licence.html' : 'games/2048/LICENSE.txt')
const instructionUrl = collection
  ? import.meta.env.BASE_URL + 'games/tatham/doc/' + props.id.slice(7) + '.html'
  : ''
const attribution = cards
  ? 'Solitairey · Paul Harrington and contributors'
  : collection
    ? 'Simon Tatham and contributors'
    : 'Gabriele Cirulli'
function escape(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
}
function loaded() {
  const doc = frame.value?.contentDocument
  if (collection && doc) {
    doc.querySelectorAll<HTMLElement>('#apology ~ *').forEach((element) => {
      element.hidden = true
    })
  }
  doc?.addEventListener('keydown', escape)
  if (collection) doc?.querySelector<HTMLCanvasElement>('#puzzlecanvas')?.focus()
  else frame.value?.focus()
}
</script>
<template>
  <section class="embedded-game-screen" :aria-label="title + ' game'" @keydown.esc="emit('close')">
    <div class="toolbar">
      <button class="close" @click="emit('close')">← Arcade</button>
      <span class="game-name">{{ title }}</span>
    </div>
    <div class="embedded-layout">
      <iframe ref="frame" :src="gameUrl" :title="'Play ' + title" @load="loaded" />
      <aside class="game-sidebar" :aria-label="title + ' information'">
        <section class="game-info">
          <small>ABOUT THIS GAME</small>
          <h2>{{ title }}</h2>
          <p>{{ description }}</p>
        </section>
        <section v-if="instructions.length" class="instructions">
          <h3>How to play</h3>
          <ul>
            <li v-for="(line, index) in instructions" :key="index">{{ line }}</li>
          </ul>
        </section>
        <section class="credits">
          <h3>Credits and license</h3>
          <p>{{ attribution }}</p>
          <p>
            <a v-if="instructionUrl" :href="instructionUrl" target="_blank" rel="noopener">Full instructions ↗</a>
            <a :href="licenseUrl" target="_blank" rel="noopener">License ↗</a>
          </p>
        </section>
      </aside>
    </div>
  </section>
</template>
<style scoped>
.embedded-game-screen {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100dvh;
  min-height: 100dvh;
  background: #faf8ef;
  color: #273b34;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  min-height: 48px;
  padding: 8px clamp(8px, 1.5vw, 16px);
  background: #e7ecd8;
  border-bottom: 2px solid #34473f;
  font: bold 14px monospace;
}
.game-name {
  min-width: 0;
  margin-left: auto;
  color: #4b5e50;
  line-height: 1.4;
  text-align: right;
  font-weight: 700;
}
.embedded-layout {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1.5fr) minmax(280px, 0.5fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
}
.game-sidebar {
  display: grid;
  align-content: start;
  gap: 12px;
  min-width: 0;
  padding: clamp(12px, 1.5vw, 18px);
  overflow: auto;
  background: #fffdf6;
}
.game-info,
.instructions,
.credits {
  padding: 14px;
  border: 1px solid #c5cdbc;
  background: #f5f3e8;
  font: 14px/1.55 system-ui, sans-serif;
}
.game-info small {
  color: #647563;
  font: 700 11px/1.4 system-ui, sans-serif;
  letter-spacing: 0.14em;
}
.game-info h2 {
  margin: 8px 0;
  color: #273b34;
  font: 700 24px/1.25 system-ui, sans-serif;
}
.instructions h3,
.credits h3 {
  margin: 0 0 10px;
  font: 700 18px/1.3 system-ui, sans-serif;
}
.game-info p,
.credits p {
  margin: 0;
}
.instructions ul {
  display: grid;
  gap: 10px;
  margin: 0;
  padding-left: 20px;
}
.credits p + p {
  margin-top: 10px;
}
.credits a {
  color: #2f634f;
  font-weight: 700;
}
.credits a + a {
  margin-left: 12px;
}
.close {
  flex: 0 0 auto;
  padding: 8px 12px;
  background: #fbf9ed;
  border: 1px solid #34473f;
  color: #263b32;
  font: 700 14px/1.3 system-ui, sans-serif;
  cursor: pointer;
}
.close:hover {
  background: #f0efdf;
}
.close:focus-visible {
  outline: 3px solid #b57938;
  outline-offset: 3px;
}
iframe {
  display: block;
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  width: 100%;
  border: 0;
}
@media (max-width: 760px) {
  .embedded-game-screen {
    height: auto;
  }
  .embedded-layout {
    flex: initial;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(60dvh, min(75dvh, 900px)) auto;
  }
  iframe {
    height: min(75dvh, 900px);
    min-height: 60dvh;
  }
  .game-sidebar {
    overflow: visible;
  }
}
@media (max-width: 480px) {
  .toolbar {
    align-items: flex-start;
    gap: 10px;
  }
  .game-name {
    max-width: 55%;
    font-size: 12px;
  }
}
</style>
