export const ARCADE_KEYS = {
  reaction: "arcade-reaction-best",
  reactionHistory: "arcade-reaction-history",
  snake: "arcade-snake-best",
  memory: "arcade-memory-best",
  game2048: "arcade-2048-best",
  tictactoe: "arcade-tictactoe-stats",
  stack: "arcade-stack-best",
}

export function readScore(key) {
  if (typeof window === "undefined") return 0

  try {
    const value = Number(window.localStorage.getItem(key))
    return Number.isFinite(value) ? value : 0
  } catch (e) {
    return 0
  }
}

export function writeScore(key, value) {
  try {
    window.localStorage.setItem(key, String(value))
  } catch (e) {}
}

export function readJson(key, fallback) {
  if (typeof window === "undefined") return fallback

  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch (e) {
    return fallback
  }
}

export function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {}
}

export const readList = (key) => readJson(key, [])
export const readStats = (key) => readJson(key, { wins: 0, losses: 0, draws: 0 })

export function getBestLabel(id) {
  const none = "no record yet"

  if (id === "tictactoe") {
    const s = readStats(ARCADE_KEYS.tictactoe)
    return s.wins || s.losses || s.draws ? s.wins + " wins" : none
  }

  const keyById = {
    reaction: ARCADE_KEYS.reaction,
    snake: ARCADE_KEYS.snake,
    memory: ARCADE_KEYS.memory,
    "2048": ARCADE_KEYS.game2048,
    stack: ARCADE_KEYS.stack,
  }
  const suffix = { reaction: " ms", memory: " moves" }

  if (!keyById[id]) return ""

  const v = readScore(keyById[id])
  return v ? "best " + v + (suffix[id] || "") : none
}
