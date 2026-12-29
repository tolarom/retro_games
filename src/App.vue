<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import GamePreview from './GamePreview.vue'
import TicTacToe from './TicTacToe.vue'
import OnlineGridGame from './OnlineGridGame.vue'
import ChessGame from './ChessGame.vue'
import RekGame from './RekGame.vue'
import SudokuGame from './SudokuGame.vue'
import ReflexGame from './ReflexGame.vue'
import EmbeddedGame from './EmbeddedGame.vue'
import instructions from './gameInstructions.json'
import cardGames from './cardCollection.json'
import puzzles from './puzzleCollection.json'
const puzzleAssets = import.meta.env.BASE_URL + 'games/tatham/'
const cardAssets = import.meta.env.BASE_URL + 'games/solitairey/'
// Pick two distinct edges and keep the endpoints away from the corners.
function flightPath() {
  const startEdge = Math.floor(Math.random() * 4)
  const endEdge = (startEdge + 1 + Math.floor(Math.random() * 3)) % 4
  function point(edge: number) {
    const along = 0.18 + Math.random() * 0.64
    switch (edge) {
      case 0:
        return { x: 0, y: along, dx: -56, dy: 0 }
      case 1:
        return { x: 1, y: along, dx: 56, dy: 0 }
      case 2:
        return { x: along, y: 0, dx: 0, dy: -56 }
      default:
        return { x: along, y: 1, dx: 0, dy: 56 }
    }
  }
  const from = point(startEdge),
    to = point(endEdge)
  const dx = (to.x - from.x) * window.innerWidth + to.dx - from.dx
  const dy = (to.y - from.y) * window.innerHeight + to.dy - from.dy
  return {
    '--from-x': `calc(${from.x * 100}vw + ${from.dx}px)`,
    '--from-y': `calc(${from.y * 100}dvh + ${from.dy}px)`,
    '--to-x': `calc(${to.x * 100}vw + ${to.dx}px)`,
    '--to-y': `calc(${to.y * 100}dvh + ${to.dy}px)`,
    '--heading': `${Math.atan2(dy, dx)}rad`,
    '--upright': dx < 0 ? -1 : 1,
  }
}
const flight = ref(flightPath())
const search = ref('')
const games: { id: string; title: string; genre: string; desc: string; preview?: string }[] = [
  {
    id: '2048',
    title: '2048',
    genre: 'Puzzle',
    desc: 'Slide matching tiles together to reach 2048.',
  },
  {
    id: 'tide',
    title: 'Tide Rally',
    genre: 'Arcade',
    desc: 'Keep the pearl bouncing above the tide.',
  },
  {
    id: 'glow',
    title: 'Firefly Flash',
    genre: 'Arcade',
    desc: 'Catch the glowing fireflies before dusk.',
  },
  {
    id: 'sudoku',
    title: 'Sudoku',
    genre: 'Puzzle',
    desc: 'Fill the grid, one deduction at a time.',
  },
  {
    id: 'tic-tac-toe',
    title: 'Tic Tac Toe',
    genre: '2 Player',
    desc: 'Take turns placing X and O to get three in a row.',
  },
  {
    id: 'connect-four',
    title: 'Connect Four',
    genre: '2 Player',
    desc: 'Drop discs into the grid and connect four in a row.',
  },
  {
    id: 'gomoku',
    title: 'Gomoku',
    genre: '2 Player',
    desc: 'Place stones and be first to connect five in a row.',
  },
  {
    id: 'chess',
    title: 'Chess',
    genre: '2 Player',
    desc: 'Move your pieces, protect your king, and checkmate your opponent.',
  },
  {
    id: 'rek',
    title: 'Rek',
    genre: '2 Player',
    desc: 'Play the Cambodian strategy game: slide stars, capture groups, and protect your king.',
  },
]
const featured = games[0]!
games.push(...cardGames, ...puzzles)
const genres = [...new Set(games.map((game) => game.genre))]
type Game = (typeof games)[number]
const page = ref('Arcade'),
  genre = ref('All genres'),
  active = ref<Game | undefined>(
    new URL(location.href).searchParams.has('room')
      ? games.find(
          (g) =>
            g.id ===
            (['connect-four', 'gomoku', 'chess', 'rek'].includes(
              new URL(location.href).searchParams.get('game') || '',
            )
              ? new URL(location.href).searchParams.get('game')
              : 'tic-tac-toe'),
        )
      : undefined,
  ),
  favorites = ref<string[]>([])
try {
  const saved = JSON.parse(localStorage.getItem('pocket-favorites') || '[]')
  if (Array.isArray(saved))
    favorites.value = saved.filter((id) => games.some((game) => game.id === id))
} catch {}
const list = computed(() =>
  games.filter(
    (g) =>
      (page.value === 'Favorites'
        ? favorites.value.includes(g.id)
        : genre.value === 'All genres'
          ? g.id !== featured.id || !!search.value.trim()
          : true) &&
      (genre.value === 'All genres' || genre.value === g.genre) &&
      g.title.toLowerCase().includes(search.value.trim().toLowerCase()),
  ),
)
function choose(p: string) {
  search.value = ''
  page.value = p
  genre.value = 'All genres'
}
function favorite(id: string) {
  favorites.value = favorites.value.includes(id)
    ? favorites.value.filter((x) => x !== id)
    : [...favorites.value, id]
  try {
    localStorage.setItem('pocket-favorites', JSON.stringify(favorites.value))
  } catch {}
}
const detailsDialog = ref<HTMLDialogElement>()
const detailsGame = ref<Game>()
const gameAlert = ref('')
const rules: Record<string, string[]> = instructions
async function showDetails(game: Game) {
  trigger = document.activeElement as HTMLElement
  detailsGame.value = game
  await nextTick()
  detailsDialog.value?.showModal()
}
function playFromDetails(game: Game) {
  detailsDialog.value?.close()
  play(game, trigger)
}
let trigger: HTMLElement | null
async function play(
  g: Game,
  returnTarget: HTMLElement | null = document.activeElement as HTMLElement,
) {
  trigger = returnTarget
  active.value = g
  await nextTick()
  document.querySelector<HTMLButtonElement>('.close')?.focus()
}
async function close(message?: string) {
  if (message) gameAlert.value = message
  if (
    active.value?.id === 'tic-tac-toe' ||
    active.value?.id === 'connect-four' ||
    active.value?.id === 'gomoku' ||
    active.value?.id === 'chess' ||
    active.value?.id === 'rek'
  ) {
    const url = new URL(location.href)
    url.searchParams.delete('room')
    url.searchParams.delete('game')
    history.replaceState(history.state, '', url)
  }
  active.value = undefined
  await nextTick()
  trigger?.focus({ preventScroll: true })
}
</script>
<template>
  <div v-if="gameAlert" class="game-alert" role="alert">
    <span>{{ gameAlert }}</span>
    <button aria-label="Dismiss alert" @click="gameAlert = ''">Dismiss</button>
  </div>
  <header v-show="!active">
    <div class="bar">
      <a href="#" class="brand" @click.prevent="choose('Arcade')">
        <img class="brand-logo" src="/Pocket Arcade pixel logo.png" alt="Pocket Arcade" width="2172" height="724" />
      </a>
      <nav>
        <button
          v-for="p in ['Arcade', 'Favorites']"
          :class="{ selected: page === p }"
          @click="choose(p)"
        >
          <span>{{ p === 'Arcade' ? '▦' : '♡' }}</span> {{ p
          }}<span v-if="p === 'Favorites' && favorites.length" class="saved-count">{{
            favorites.length
          }}</span>
        </button>
      </nav>
      <div class="online">{{ games.length }} GAMES</div>
    </div>
  </header>
  <div v-if="!active" class="sky-margins" aria-hidden="true">
    <i class="sky-left"></i><i class="sky-right"></i>
  </div>
  <div
    v-if="!active"
    class="nyan-flight"
    aria-hidden="true"
    :style="flight"
    @animationiteration="flight = flightPath()"
  >
    <img src="/tiny-nyan.gif" alt="" width="50" height="25" />
  </div>
  <main v-show="!active">
    <div class="heading">
      <h1>{{ page === 'Arcade' ? 'The arcade' : 'Your favorites' }}<em>.</em></h1>
    </div>
    <section v-if="page === 'Arcade'" class="hero">
      <div class="heroCopy">
        <small class="badge">★ FEATURED GAME</small>
        <h2>{{ featured.title }}</h2>
        <p>{{ featured.desc }}</p>

        <div class="heroActions">
          <button class="action" @click="play(featured)">▶ &nbsp; Play game</button
          ><button class="detail-button" @click="showDetails(featured)" aria-haspopup="dialog">
            Details</button
          ><button
            class="heart"
            :aria-pressed="favorites.includes(featured.id)"
            :aria-label="'Favorite ' + featured.title"
            @click="favorite(featured.id)"
          >
            {{ favorites.includes(featured.id) ? '♥' : '♡' }}
          </button>
        </div>
      </div>
      <div class="orbit-art" aria-hidden="true"></div>
    </section>
    <div class="library">
      <h2>
        <span class="gridIcon">▦</span> {{ page === 'Arcade' ? 'Game library' : 'Saved games' }}
      </h2>
      <input
        v-model="search"
        class="search"
        type="search"
        aria-label="Search games"
        placeholder="Search games"
      />
    </div>
    <div class="genre-tabs" role="group" aria-label="Filter by genre">
      <button
        v-for="category in ['All genres', ...genres]"
        :key="category"
        :aria-pressed="genre === category"
        @click="genre = category"
      >
        {{ category === 'All genres' ? 'All games' : category }}
      </button>
    </div>
    <div class="cards">
      <article v-for="g in list" :key="g.id" :data-genre="g.genre">
        <button class="picture" :aria-label="'Play ' + g.title" @click="play(g)">
          <GamePreview :game="g" />
        </button>
        <div class="details">
          <small :class="g.id">{{ g.genre }}</small><button
            class="save"
            :aria-label="'Favorite ' + g.title"
            :aria-pressed="favorites.includes(g.id)"
            @click="favorite(g.id)"
          >
            {{ favorites.includes(g.id) ? '♥' : '♡' }}
          </button>
          <h3>{{ g.title }}</h3>
          <div class="card-actions">
            <button class="launch" @click="play(g)">Play game <span>→</span></button>
            <button
              class="detail-button"
              aria-haspopup="dialog"
              :aria-label="'Details for ' + g.title"
              @click="showDetails(g)"
            >
              Details
            </button>
          </div>
        </div>
      </article>
    </div>
    <section v-if="!list.length" class="empty">
      <p role="status">
        {{
          search.trim()
            ? 'No games match your search.'
            : favorites.length
              ? 'No saved games in this genre.'
              : 'Tap a heart on a game to save it here.'
        }}
      </p>
      <button
        v-if="search.trim() || genre !== 'All genres'"
        class="detail-button"
        @click="choose(page)"
      >
        Clear filters
      </button>
      <button v-else class="detail-button" @click="choose('Arcade')">Browse games</button>
    </section>
    <footer>
      <b>▦ &nbsp; POCKET ARCADE</b><span>END OF COLLECTION <i /></span>
    </footer>
  </main>
  <main v-if="active" class="game-view" aria-label="Game screen">
    <EmbeddedGame
      v-if="active.genre === 'Cards' || active.id === '2048' || active.id.startsWith('puzzle-')"
      :id="active.id"
      :title="active.title"
      :description="active.desc"
      :instructions="rules[active.id] ?? []"
      @close="close"
    />
    <TicTacToe v-else-if="active.id === 'tic-tac-toe'" @close="close" />
    <OnlineGridGame
      v-else-if="active.id === 'connect-four' || active.id === 'gomoku'"
      :game="active.id === 'connect-four' ? 'connect-four' : 'gomoku'"
      @close="close"
    />
    <ChessGame v-else-if="active.id === 'chess'" @close="close" />
    <RekGame v-else-if="active.id === 'rek'" @close="close" />
    <SudokuGame v-else-if="active.id === 'sudoku'" @close="close" />
    <ReflexGame
      v-else-if="active.id === 'tide' || active.id === 'glow'"
      :id="active.id"
      :title="active.title"
      @close="close"
    />
  </main>
  <dialog v-if="!active" ref="detailsDialog" class="game-details" aria-labelledby="detail-title">
    <template v-if="detailsGame">
      <div class="detail-preview"><GamePreview :game="detailsGame" /></div>
      <div class="detail-heading">
        <small>{{ detailsGame.genre }}</small><button
          autofocus
          class="detail-button"
          @click="detailsDialog?.close()"
        >
          Close
        </button>
      </div>
      <h2 id="detail-title">{{ detailsGame.title }}</h2>
      <p>{{ detailsGame.desc }}</p>
      <div class="rule-body">
        <h3>How to play</h3>
        <p v-for="line in rules[detailsGame.id]" :key="line">{{ line }}</p>
        <p v-if="detailsGame.id.startsWith('puzzle-')">
          <a
            :href="puzzleAssets + 'doc/' + detailsGame.id.slice(7) + '.html'"
            target="_blank"
            rel="noopener"
            >Full instructions ↗</a
          >
          ·
          <a :href="puzzleAssets + 'doc/licence.html'" target="_blank" rel="noopener"
            >Credits and license ↗</a
          >
        </p>
        <p v-if="detailsGame.genre === 'Cards'">
          Solitairey · Paul Harrington and contributors ·
          <a :href="cardAssets + 'LICENSE.txt'" target="_blank" rel="noopener">License ↗</a>
        </p>
      </div>
      <div class="detail-footer">
        <button class="action" @click="playFromDetails(detailsGame)">Play game</button>
        <button
          class="detail-button"
          :aria-pressed="favorites.includes(detailsGame.id)"
          @click="favorite(detailsGame.id)"
        >
          {{ favorites.includes(detailsGame.id) ? 'Saved to favorites' : 'Save to favorites' }}
        </button>
      </div>
    </template>
  </dialog>
</template>
<style>
html {
  scrollbar-gutter: stable;
}
html:has(.game-view) {
  scrollbar-gutter: auto;
}
html:has(dialog:modal),
body:has(dialog:modal) {
  overflow: hidden;
  overscroll-behavior: none;
}
dialog:modal {
  overscroll-behavior: contain;
}
.game-alert {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 2px solid #b57938;
  background: #fff0c4;
  color: #273b34;
  font-weight: bold;
  text-align: center;
}
.game-alert button {
  padding: 6px 10px;
  border: 1px solid #536c59;
  background: #faf8eb;
}
.puzzle-preview {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
  padding: 8px;
  background: #dce5d3;
}
.library {
  gap: 8px;
  flex-wrap: wrap;
}
.library .search {
  margin-left: auto;
  width: min(165px, 42vw);
  border: 1px solid #40594b;
  background: #faf8eb;
  padding: 7px 9px;
  color: inherit;
  font: inherit;
  font-size: 13px;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  color: #273b34;
  background: #f7f5e9;
  background-image: radial-gradient(#7b836b30 0.7px, transparent 0.8px);
  background-size: 5px 5px;
  font-family: Arial, Helvetica, sans-serif;
}
button,
select,
a {
  font: inherit;
  color: inherit;
}
button,
select {
  cursor: pointer;
}
button:focus-visible,
a:focus-visible,
select:focus-visible {
  outline: 3px solid #bd5b45;
  outline-offset: 3px;
}
header {
  background: #233d36;
  color: #fff9e9;
  border-bottom: 4px solid #9bb994;
}
.bar,
main {
  max-width: 1180px;
  margin: auto;
  padding: 0 42px;
}
.game-view {
  max-width: none;
  width: 100%;
  min-height: 100dvh;
  margin: 0;
  padding: 0;
}
.bar {
  height: 70px;
  display: flex;
  align-items: center;
  gap: 50px;
}
.brand,
h1,
h2,
h3 {
  font-family: 'Courier New', monospace;
  font-weight: 900;
  letter-spacing: -0.075em;
}
.brand-logo { display: block; width: clamp(106px, 15vw, 164px); height: auto; }
.brand {
  display: flex;
  align-items: center;
  gap: 14px;
  color: inherit;
  text-decoration: none;
  font-size: 23px;
}
.alien {
  width: 35px;
  height: 35px;
  display: grid;
  place-items: center;
  background: #e9ae9c;
  border: 2px solid #182c26;
  box-shadow: 2px 2px #13251e;
}
.alien i {
  width: 22px;
  height: 19px;
  background: #2e4239;
  clip-path: polygon(
    15% 0,
    30% 0,
    30% 14%,
    70% 14%,
    70% 0,
    85% 0,
    85% 26%,
    95% 26%,
    95% 46%,
    100% 46%,
    100% 80%,
    85% 80%,
    85% 60%,
    76% 60%,
    76% 83%,
    90% 83%,
    90% 100%,
    65% 100%,
    65% 76%,
    35% 76%,
    35% 100%,
    10% 100%,
    10% 83%,
    24% 83%,
    24% 60%,
    15% 60%,
    15% 80%,
    0 80%,
    0 46%,
    5% 46%,
    5% 26%,
    15% 26%
  );
  position: relative;
}
.alien i:after {
  content: '';
  position: absolute;
  background: #e9ae9c;
  width: 4px;
  height: 3px;
  top: 7px;
  left: 5px;
  box-shadow: 8px 0 #e9ae9c;
}
nav {
  display: flex;
  gap: 8px;
}
nav button {
  border: 1px solid transparent;
  background: transparent;
  color: #ced8cb;
  padding: 8px 13px;
  font-weight: bold;
  font-size: 14px;
}
nav span {
  font-size: 18px;
  vertical-align: -1px;
}
nav .selected {
  border-color: #6d8272;
  background: #40594c;
  color: #fff9e9;
}
.online,
small,
footer {
  font:
    700 10px/1.3 'Courier New',
    monospace;
  letter-spacing: 0.1em;
}
.online {
  margin-left: auto;
  color: #c2d4bc;
}
.online i,
.dot,
footer i {
  display: inline-block;
  width: 7px;
  height: 7px;
  background: #a9c28d;
  margin-right: 6px;
}
.heading {
  margin: 39px 0 25px;
}
.heading small {
  color: #596f5e;
}
.dot {
  background: #748d71;
  width: 8px;
  height: 8px;
}
h1 {
  font-size: clamp(40px, 4vw, 60px);
  margin: 6px 0;
  line-height: 1;
}
em {
  color: #bb7669;
  font-style: normal;
}
p {
  margin: 0;
  line-height: 1.55;
  color: #596258;
  font-size: 15px;
}
.hero,
article {
  border: 2px solid #334438;
  box-shadow: 4px 4px 0 #a4ae97;
}
.hero {
  display: grid;
  grid-template-columns: 39% 61%;
  background: #e7ecd8;
}
.heroCopy {
  padding: 27px 30px;
}
.badge {
  background: #f1c8ad;
  border: 1px solid;
  padding: 4px 7px;
  display: inline-block;
}
.hero h2 {
  font-size: clamp(30px, 3.3vw, 47px);
  margin: 13px 0 6px;
  line-height: 1;
}
.heroCopy p {
  max-width: 310px;
  font-size: 14px;
}
.heroActions {
  margin-top: 18px;
  display: flex;
  gap: 10px;
}
.action,
.heart,
select {
  border: 1.5px solid #304438;
  border-radius: 2px;
}
.action,
.heart {
  box-shadow: 2px 2px #899781;
  padding: 9px 15px;
  font-weight: bold;
  font-size: 14px;
  background: #324e40;
  color: #fcf9e9;
}
.heart {
  background: #f7f6e9;
  color: #33483b;
  font-size: 21px;
  padding: 3px 10px;
}
.heroArt {
  overflow: hidden;
  border-left: 2px solid #38483c;
  min-height: 195px;
}
.library {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 31px 0 15px;
}
.library h2 {
  font-size: 27px;
  margin: 0;
}
.gridIcon {
  font: 26px monospace;
}
.library select {
  padding: 7px 9px;
  background: #f9f7eb;
  font-size: 12px;
  font-weight: bold;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 22px;
}
article {
  background: #fbf9ed;
  overflow: hidden;
}
.picture {
  display: block;
  border: 0;
  border-bottom: 2px solid #334438;
  padding: 0;
  width: 100%;
  height: auto;
  aspect-ratio: 2.54;
}
.details {
  padding: 15px 17px;
}
.details small {
  display: inline-block;
  padding: 3px 6px;
  background: #dce4ee;
  letter-spacing: 0.065em;
  text-transform: uppercase;
  font-size: 9px;
}
.save {
  float: right;
  border: 0;
  background: none;
  font: 22px/1 Arial;
  padding: 0 2px;
}
.details h3 {
  margin: 8px 0 3px;
  font-size: 25px;
}
.details p {
  font-size: 13px;
}
.card-actions,
.detail-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.card-actions {
  margin-top: 14px;
  border-top: 1px dashed #b6bdac;
  padding-top: 10px;
}
.detail-button {
  background: #faf8eb;
  border: 1px solid #6c806d;
  padding: 6px 10px;
  font-weight: bold;
  font-size: 13px;
}
.game-details {
  position: fixed;
  padding: 0;
  width: min(520px, 94vw);
  max-height: min(85dvh, 780px);
  border: 1px solid #76648b;
  border-radius: 18px;
  background-color: #191a2b;
  color: #f8f3ff;
  box-shadow: 0 24px 80px #09081199;
}
.game-details::backdrop {
  background: #0d0c18bf;
}
.detail-preview {
  height: clamp(82px, 18dvh, 150px);
  overflow: hidden;
  background: #d5d9ca;
}
.detail-preview .puzzle-preview {
  object-fit: contain;
}
.game-details .detail-heading,
.game-details h2,
.game-details > p,
.rule-body,
.detail-footer {
  padding-inline: clamp(16px, 4vw, 26px);
}
.game-details .detail-heading {
  margin: 16px 0 6px;
}
.detail-heading small {
  color: #d3ecad;
  font: 700 12px monospace;
  text-transform: uppercase;
}
.game-details h2 {
  font:
    800 clamp(28px, 4vw, 38px)/1.1 Arial,
    sans-serif;
  letter-spacing: -0.04em;
  margin: 0;
}
.game-details p {
  color: #d8d2e0;
  margin: 8px 0 12px;
  line-height: 1.6;
}
.rule-body h3 {
  margin: 20px 0 8px;
  color: #faf7ff;
}
.rule-body a {
  color: #ceebb0;
}
.detail-footer {
  position: sticky;
  bottom: 0;
  background: #242331;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  border-top: 1px solid #4a4256;
  padding-block: 12px;
}
.detail-footer .action {
  color: #233326;
  background: #c6ef9b;
  border: 0;
  border-radius: 8px;
  box-shadow: none;
}
.game-details .detail-button,
.empty .detail-button {
  color: #efe9fa;
  background: #383245;
  border: 1px solid #675c75;
  border-radius: 8px;
}
.game-details .detail-button[aria-pressed='true'] {
  color: #c6ef9b;
  border-color: #87a76f;
}
header nav .saved-count {
  display: inline-block;
  vertical-align: middle;
  border-radius: 12px;
  padding: 1px 6px;
  margin-left: 4px;
  background: #514859;
  color: #f7f1ff;
  font: 700 11px monospace;
}
main .empty {
  text-align: center;
  border: 1px dashed #5a5168;
  border-radius: 14px;
  background: #201e2c;
}
main .empty p {
  color: #d5cddd;
  margin-bottom: 12px;
}
.card-actions .launch {
  margin: 0;
  padding: 6px 0;
  border: 0;
  width: auto;
  gap: 8px;
}
.heroActions {
  flex-wrap: wrap;
}
.launch {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  margin-top: 14px;
  padding: 10px 0 0;
  border: 0;
  border-top: 1px dashed #b6bdac;
  background: none;
  font-weight: bold;
  font-size: 13px;
}
.launch span {
  font-size: 18px;
}
button:hover {
  filter: brightness(0.94);
}
footer {
  margin: 32px 0 24px;
  padding-top: 15px;
  border-top: 1px dashed #aab39d;
  display: flex;
  justify-content: space-between;
  color: #737f70;
  font-size: 9px;
}
footer i {
  width: 5px;
  height: 5px;
  margin: 0 0 1px 4px;
}
.empty {
  padding: 30px 0;
}
@media (max-width: 760px) {
  .bar,
  main {
    padding-left: 20px;
    padding-right: 20px;
  }
  .bar {
    gap: 18px;
  }
  .online {
    display: none;
  }
  .bar {
    justify-content: space-between;
  }
  .cards {
    gap: 12px;
  }
  .heroCopy {
    padding: 20px;
  }
  .hero {
    grid-template-columns: 43% 57%;
  }
  .details {
    padding: 12px;
  }
  .details h3 {
    font-size: 20px;
  }
}
@media (max-width: 600px) {
  .bar {
    height: 61px;
    gap: 6px;
  }
  .brand {
    font-size: 18px;
    gap: 6px;
  }
  nav {
    gap: 0;
  }
  nav button {
    padding: 6px;
    font-size: 12px;
  }
  .heading {
    margin-top: 26px;
  }
  .hero {
    display: flex;
    flex-direction: column-reverse;
  }
  .heroArt {
    height: 150px;
    min-height: 0;
    border-left: 0;
    border-bottom: 2px solid;
  }
  .cards {
    grid-template-columns: 1fr;
  }
  .picture {
    aspect-ratio: 2.9;
  }
  .library h2 {
    font-size: 24px;
  }
  .heroCopy p {
    max-width: none;
  }
}
#app {
  isolation: isolate;
}
.nyan-flight {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: -1;
}
.nyan-flight img {
  position: absolute;
  left: -25px;
  top: -12.5px;
  width: 50px;
  height: 25px;
  image-rendering: pixelated;
  animation: nyan-crossing 24s linear infinite;
}
@keyframes nyan-crossing {
  from {
    transform: translate(var(--from-x), var(--from-y)) rotate(var(--heading)) scaleY(var(--upright));
  }
  63%,
  to {
    transform: translate(var(--to-x), var(--to-y)) rotate(var(--heading)) scaleY(var(--upright));
  }
}
@media (prefers-reduced-motion: reduce) {
  .nyan-flight {
    display: none;
  }
}
/* Side scenery occupies the unused space outside the centered library. */
.sky-margins {
  display: none;
}
@media (min-width: 1260px) {
  .sky-margins {
    display: block;
    pointer-events: none;
  }
  .sky-margins i {
    position: fixed;
    top: 80px;
    bottom: 0;
    width: calc((100% - 1110px) / 2);
    background-size: contain;
    background-position: center;
    background-repeat: no-repeat;
    image-rendering: pixelated;
    pointer-events: none;
  }
  .sky-left {
    left: 0;
    background-image: url('/meteors-left.gif'), url('/sky-left.png');
  }
  .sky-right {
    right: 0;
    background-image: url('/meteors-right.gif'), url('/sky-right.png');
  }
}
@media (prefers-reduced-motion: reduce) {
  .sky-left {
    background-image: url('/sky-left.png');
  }
  .sky-right {
    background-image: url('/sky-right.png');
  }
}
/* Retro arcade library */
@font-face {
  font-family: 'Pocket Pixel';
  src: url('/pocket-pixel.ttf') format('truetype');
  font-display: swap;
}

body {
  background:
    url('/pixel-stars.png') repeat,
    linear-gradient(165deg, #475c85, #656389 58%, #877084) fixed;
  color: #f5f1fa;
}
#app:has(.sky-margins)::before {
  content: '';
  position: fixed;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  background: url('/pixel-stars.png') repeat,
    #415b77 url('/library-dusk.png') center / 100% 100% no-repeat;
  image-rendering: pixelated;
}
header {
  background: #344361;
  border-bottom: 3px solid #8da2b7;
}
header .brand {
  color: #faf6ff;
}
header .alien {
  background: #9de9f1;
  border-radius: 2px;
  box-shadow: 3px 3px 0 #96a8b880;
}
header nav button {
  border-radius: 2px;
  color: #e8e7f1;
}
header nav .selected {
  color: #283b55;
  background: #c9e7f2;
  border-color: #819fb3;
}
header .online {
  color: #ddd9ec;
  letter-spacing: 0.14em;
}
main .heading {
  margin: 32px 0 18px;
}
main h1,
main .library h2,
main .details h3,
.brand {
  font-family: Arial, Helvetica, sans-serif;
  font-weight: 800;
  letter-spacing: -0.055em;
}
main h1 {
  font-size: clamp(36px, 4.4vw, 62px);
}
main h1 em {
  color: #ffd49e;
}
main .hero {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-columns: 46% 54%;
  background: linear-gradient(110deg, #3f4a73, #515780 60%, #686589);
  border: 2px solid #91a3b2;
  border-radius: 2px;
  box-shadow: 3px 3px 0 #96a8b880;
}
main .heroCopy {
  padding: clamp(22px, 3vw, 40px);
  z-index: 1;
}
main .badge {
  border: 0;
  background: none;
  color: #f6dba7;
  padding: 0;
  letter-spacing: 0.13em;
}
main .hero h2 {
  font:
    900 clamp(52px, 6vw, 82px)/1 Arial,
    sans-serif;
  letter-spacing: -0.08em;
  margin: 8px 0;
  color: #33415a;
}
main .heroCopy p {
  color: #ece9f4;
}
main .hero .action {
  background: #ffd185;
  color: #14283a;
  border: 0;
  box-shadow: 3px 3px 0 #96a8b880;
  border-radius: 2px;
  padding: 12px 18px;
}
main .hero .detail-button,
main .hero .heart {
  background: #fffaf1;
  color: #35475d;
  border: 1px solid #9b9bad;
  border-radius: 2px;
  box-shadow: 3px 3px 0 #96a8b880;
}
.orbit-art {
  image-rendering: pixelated;
  background: url('/twilight-orbit.gif') 62% 48% / cover no-repeat;
  mask-image: linear-gradient(90deg, transparent, #000 19%);
  min-height: 230px;
}
main .library {
  margin: 30px 0 12px;
}
main .library h2 {
  color: #fff4df;
}
.gridIcon {
  color: #b6e7e4;
}
main .library .search {
  width: min(240px, 100%);
  background: #e5e8f1;
  border: 1px solid #97a8b9;
  border-radius: 2px;
  color: #283b55;
  padding: 10px 13px;
  color: #283b55;
}
.search::placeholder {
  color: #68778a;
}
.genre-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin: 0 0 18px;
}
.genre-tabs button {
  background: #dbe0ed;
  border: 1px solid #9ca8b8;
  color: #35475d;
  border-radius: 2px;
  padding: 7px 13px;
  font-size: 13px;
}
.genre-tabs button[aria-pressed='true'] {
  background: #b6e8fa;
  color: #192535;
  border-color: #b6e8fa;
}
.cards article {
  border: 2px solid #92a2b2;
  border-radius: 2px;
  background: #d9dceb;
  box-shadow: 3px 3px 0 #96a8b880;
  transition: border-color 0.15s;
}
.cards article:focus-within,
.cards article:hover {
  border-color: #9a8da9;
}
.cards .picture {
  border-bottom: 1px solid #b6c5ce;
}
.cards .details {
  padding: 15px 17px;
}
.cards h3 {
  color: #2c3c56;
}
.cards .details small {
  color: #cce3ff;
  background: #38435a;
  border-radius: 4px;
}
.cards [data-genre='Cards'] small {
  color: #e9c8ff;
  background: #4a3657;
}
.cards [data-genre='Puzzle'] small {
  color: #f8d49d;
  background: #504238;
}
.cards .save {
  color: #596780;
}
.cards .save[aria-pressed='true'],
main .heart[aria-pressed='true'] {
  color: #9b385b;
}
.cards .card-actions {
  border-top: 1px solid #d4dce3;
}
.cards .launch {
  color: #196272;
}
.cards .detail-button {
  border-radius: 2px;
  border: 1px solid #a1adbb;
  color: #334761;
  background: #eef3f7;
}
.cards .puzzle-preview {
  background: #e4eae8;
}
main .empty,
main footer {
  color: #ede7f0;
}
header .brand,
main:not(.game-view) h1,
main .hero h2,
main .library h2,
.game-details h2 {
  font-family: 'Pocket Pixel', monospace;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0;
  line-height: 1.18;
}
header .brand {
  font-size: clamp(15px, 1.8vw, 22px);
  color: #ffe1b4;
}
main:not(.game-view) h1 {
  font-size: clamp(31px, 5vw, 62px);
  text-shadow: 3px 3px #454867;
}
main .hero h2 {
  color: #ffe3bc;
  text-shadow: 4px 4px #755670;
}
main .library h2 {
  font-size: clamp(18px, 2.5vw, 26px);
}
main .hero .action,
.genre-tabs button[aria-pressed='true'] {
  box-shadow:
    inset 0 2px #ffffff70,
    inset 0 -3px #16192742,
    3px 3px #96a8b880;
}
main .hero button:active,
.genre-tabs button:active {
  transform: translate(1px, 2px);
}
.cards .details h3 {
  font-family: 'Courier New', monospace;
  font-weight: 900;
  letter-spacing: -0.06em;
}
.cards .picture {
  position: relative;
}
.cards .picture::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(transparent 0 3px, #17213910 3px 4px);
}
.game-details {
  border-radius: 2px;
  border: 2px solid #9482ae;
}
header nav .saved-count {
  background: #d9e6ed;
  color: #32465c;
}
main .empty,
.game-details,
.detail-footer {
  background: #e4e3ed;
  color: #293b55;
}
main .empty p,
.game-details p,
.game-details h3 {
  color: #46566d;
}
.detail-heading small,
.rule-body a {
  color: #326575;
}
.game-details .detail-button,
.empty .detail-button {
  background: #edf3f7;
  color: #334761;
  border-color: #a1adbb;
}
.game-details .detail-button[aria-pressed='true'] {
  color: #255e46;
  background: #d6eada;
}
.detail-footer {
  border-color: #c8d2db;
}
.game-details::backdrop {
  background: #35466180;
}
@media (prefers-reduced-motion: reduce) {
  .orbit-art {
    background-image: url('/twilight-orbit.png');
  }
}
@media (max-width: 600px) {
  main .hero {
    grid-template-columns: 1fr;
  }
  main .orbit-art {
    grid-row: 1;
    height: 158px;
    min-height: 0;
    mask-image: linear-gradient(0deg, transparent, #000 22%);
    background-position: 65% 48%;
  }
  main .heroCopy {
    padding: 18px;
  }
  main .hero h2 {
    font-size: 42px;
  }
  main .library .search {
    width: 100%;
  }
  .cards {
    gap: 15px;
  }
}
</style>
