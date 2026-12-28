export type SudokuDifficulty = 'Easy' | 'Medium' | 'Hard'
export type SudokuScore = { timeMs: number; attempts: number }
export type SudokuBestScores = Partial<Record<SudokuDifficulty, SudokuScore>>

type ScoreStorage = Pick<Storage, 'getItem' | 'setItem'>

const storageKey = 'pocket-sudoku-best-v1'
const difficulties: SudokuDifficulty[] = ['Easy', 'Medium', 'Hard']

function browserStorage(): ScoreStorage | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

function validScore(value: unknown): value is SudokuScore {
  if (!value || typeof value !== 'object') return false
  const score = value as Partial<SudokuScore>
  return (
    typeof score.timeMs === 'number' &&
    Number.isFinite(score.timeMs) &&
    score.timeMs >= 0 &&
    Number.isInteger(score.attempts) &&
    score.attempts! >= 0
  )
}

export function formatTime(elapsedMs: number): string {
  const seconds = Number.isFinite(elapsedMs) ? Math.floor(Math.max(0, elapsedMs) / 1000) : 0
  const paddedSeconds = String(seconds % 60).padStart(2, '0')
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 60) {
    const hoursText = String(Math.floor(minutes / 60)).padStart(2, '0')
    const minutesText = String(minutes % 60).padStart(2, '0')
    return `${hoursText}:${minutesText}:${paddedSeconds}`
  }
  return `${String(minutes).padStart(2, '0')}:${paddedSeconds}`
}

export function loadBestScores(storage: ScoreStorage | undefined = browserStorage()): SudokuBestScores {
  if (!storage) return {}
  try {
    const stored: unknown = JSON.parse(storage.getItem(storageKey) || 'null')
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
    const scores: SudokuBestScores = {}
    for (const difficulty of difficulties) {
      const score = (stored as Record<string, unknown>)[difficulty]
      if (validScore(score)) scores[difficulty] = { ...score }
    }
    return scores
  } catch {
    return {}
  }
}

export function saveBestScore(
  difficulty: SudokuDifficulty,
  score: SudokuScore,
  storage: ScoreStorage | undefined = browserStorage(),
) {
  if (!storage || !difficulties.includes(difficulty) || !validScore(score)) return
  try {
    const scores = loadBestScores(storage)
    const current = scores[difficulty]
    if (current && current.timeMs <= score.timeMs) return
    storage.setItem(storageKey, JSON.stringify({ ...scores, [difficulty]: score }))
  } catch {}
}