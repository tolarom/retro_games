<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
const props = defineProps<{ scene: string }>()
const canvas = ref<HTMLCanvasElement>()
function draw() {
  const c = canvas.value!
  c.width = 240
  c.height = 108
  const g = c.getContext('2d')!
  const w = c.width,
    h = c.height
  function rect(x: number, y: number, a: number, b: number, color: string) {
    g.fillStyle = color
    g.fillRect(x, y, a, b)
  }
  if (props.scene === 'tic-tac-toe') {
    rect(0, 0, w, h, '#a9c5ae')
    rect(78, 9, 84, 84, '#f5efdd')
    for (const offset of [27, 55]) {
      rect(78 + offset, 9, 2, 84, '#557468')
      rect(78, 9 + offset, 84, 2, '#557468')
    }
    g.font = 'bold 22px monospace'
    g.textAlign = 'center'
    for (const [i, mark] of [
      [0, 'X'],
      [1, 'O'],
      [4, 'X'],
      [6, 'O'],
      [8, 'X'],
    ] as const) {
      g.fillStyle = mark === 'X' ? '#305d57' : '#a35040'
      g.fillText(mark, 92 + (i % 3) * 28, 30 + Math.floor(i / 3) * 28)
    }
    return
  }
  if (props.scene === 'chess') {
    rect(0, 0, w, h, '#a9c5ae')
    const left = 79,
      top = 7,
      size = 82,
      cell = size / 8
    for (let row = 0; row < 8; row++)
      for (let column = 0; column < 8; column++) {
        rect(left + column * cell, top + row * cell, cell, cell, (row + column) % 2 ? '#70896e' : '#f0dfbd')
        const piece = ['♜♞♝♛♚♝♞♜', '♟♟♟♟♟♟♟♟', '', '', '', '', '♙♙♙♙♙♙♙♙', '♖♘♗♕♔♗♘♖'][row]?.[column]
        if (piece) {
          g.font = '12px serif'
          g.textAlign = 'center'
          g.fillStyle = row < 2 ? '#26342c' : '#fffaf0'
          g.fillText(piece, left + column * cell + cell / 2, top + row * cell + cell * 0.72)
        }
      }
    return
  }
  if (props.scene === 'rek') {
    rect(0, 0, w, h, '#a9c5ae')
    const left = 79,
      top = 7,
      size = 82,
      cell = size / 8
    for (let row = 0; row < 8; row++)
      for (let column = 0; column < 8; column++) {
        rect(
          left + column * cell,
          top + row * cell,
          cell,
          cell,
          (row + column) % 2 ? '#70896e' : '#f0dfbd',
        )
        const black =
          row === 5 || (row === 6 && column === 0) || (row === 7 && column > 0)
        const white =
          (row === 0 && column < 7) || (row === 1 && column === 7) || row === 2
        if (!black && !white) continue
        const king = (black && row === 6 && column === 0) || (white && row === 1 && column === 7)
        g.font = `${king ? 'bold 15px' : 'bold 12px'} serif`
        g.textAlign = 'center'
        g.fillStyle = black ? '#26342c' : '#fffaf0'
        g.fillText(
          king ? '●' : black ? '★' : '☆',
          left + column * cell + cell / 2,
          top + row * cell + cell * 0.72,
        )
      }
    return
  }
  if (props.scene === 'connect-four' || props.scene === 'gomoku') {
    const connectFour = props.scene === 'connect-four'
    rect(0, 0, w, h, connectFour ? '#a9c5ae' : '#cbb68c')
    if (connectFour) {
      rect(53, 14, 134, 82, '#527d91')
      for (let row = 0; row < 3; row++)
        for (let column = 0; column < 5; column++) {
          g.beginPath()
          g.arc(66 + column * 26, 27 + row * 25, 8, 0, Math.PI * 2)
          g.fillStyle = (row + column) % 2 ? '#f0d07a' : '#b75c4d'
          g.fill()
        }
    } else {
      rect(42, 12, 156, 84, '#e0cfaa')
      for (let row = 0; row < 7; row++) {
        rect(53, 22 + row * 10, 134, 1, '#826f4c')
        rect(53 + row * 22, 22, 1, 61, '#826f4c')
      }
      for (const [x, y, color] of [
        [75, 43, '#282824'],
        [97, 53, '#eee8d8'],
        [119, 43, '#282824'],
        [141, 63, '#eee8d8'],
        [163, 53, '#282824'],
      ] as const) {
        g.beginPath()
        g.arc(x, y, 5, 0, Math.PI * 2)
        g.fillStyle = color
        g.fill()
      }
    }
    return
  }
  if (props.scene === 'tide' || props.scene === 'glow') {
    const tide = props.scene === 'tide'
    rect(0, 0, w, h, tide ? '#639eaa' : '#405663')
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 9; x++) {
        const left = x * 31 + (y % 2) * 11,
          top = 14 + y * 21 + (x % 3) * 2
        rect(left, top, tide ? 12 : 2, 2, tide ? '#94c4be' : '#8faaa0')
        rect(left + 2, top - 2, tide ? 6 : 2, 2, tide ? '#94c4be' : '#607e78')
      }
    if (tide) {
      rect(80, 71, 66, 8, '#324e52')
      rect(82, 69, 62, 6, '#f0be85')
      for (let i = 0; i < 4; i++) rect(135 - i * 6, 24 + i * 6, 3, 3, '#bbdad0')
      rect(108, 49, 10, 10, '#fff0bd')
      rect(110, 47, 6, 2, '#fff8dd')
    } else {
      for (const [x, y] of [
        [66, 60],
        [119, 38],
        [166, 64],
      ] as const) {
        rect(x - 9, y - 5, 7, 5, '#b6d4c5')
        rect(x + 3, y - 7, 7, 6, '#b6d4c5')
        rect(x - 3, y - 3, 7, 8, '#4a4644')
        rect(x - 3, y + 3, 7, 5, '#f6d374')
        rect(x - 1, y + 8, 3, 2, '#f9e6a6')
      }
    }
    return
  }
  if (props.scene === 'sudoku') {
    rect(0, 0, w, h, '#9cb7aa')
    for (let y = 0; y < h; y += 12) for (let x = 0; x < w; x += 12) rect(x, y, 2, 2, '#84a698')
    rect(84, 13, 78, 84, '#748d7c')
    rect(80, 9, 78, 84, '#f7edd5')
    g.font = 'bold 15px monospace'
    g.fillStyle = '#42604e'
    g.textAlign = 'center'
    for (let i = 0; i < 9; i++) {
      const x = 87 + (i % 3) * 22,
        y = 18 + Math.floor(i / 3) * 22
      rect(x, y, 21, 21, '#dbdfc6')
      if (i !== 2 && i !== 4 && i !== 6) {
        g.fillStyle = '#42604e'
        g.fillText(String([5, 3, 4, 6, 7, 2, 1, 9, 8][i]), x + 10, y + 16)
      }
    }
    return
  }
  if (props.scene === '2048') {
    rect(0, 0, w, h, '#c6ae93')
    const colors = ['#f3ddad', '#e7b77f', '#d8956e', '#be785f']
    colors.forEach((color, i) => {
      const x = 25 + i * 47,
        y = 48 - i * 5
      rect(x + 2, y + 3, 40, 36, '#8b7866')
      rect(x, y, 40, 36, color)
      g.font = 'bold 16px monospace'
      g.fillStyle = '#473e37'
      g.textAlign = 'center'
      g.fillText(String(2 ** (i + 1)), x + 20, y + 23)
    })
    return
  }
}
onMounted(draw)
watch(() => props.scene, draw)
</script>
<template><canvas ref="canvas" aria-hidden="true"></canvas></template>
<style scoped>
canvas {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
  object-fit: cover;
}
</style>
