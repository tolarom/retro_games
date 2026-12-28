import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { chessPieceImages } from './chessPieces.ts'

test('every chess color and piece uses a valid bundled Cburnett SVG', () => {
  const pieceTypes = ['k', 'q', 'r', 'b', 'n', 'p']

  for (const [color, pieceMap] of Object.entries(chessPieceImages)) {
    assert.deepEqual(Object.keys(pieceMap).sort(), [...pieceTypes].sort())
    for (const pieceType of pieceTypes) {
      const source = pieceMap[pieceType]
      assert.equal(source, `/chess-pieces/cburnett/${color}${pieceType.toUpperCase()}.svg`)
      const svg = readFileSync(new URL(`../public${source}`, import.meta.url), 'utf8')
      assert.match(svg, /^<svg\s/)
      assert.match(svg, /viewBox="0 0 45 45"/)
    }
  }
})