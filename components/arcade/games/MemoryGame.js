"use client"

import { useEffect, useRef, useState } from "react"
import styles from "../ArcadeModal.module.css"
import { ARCADE_KEYS, readScore, writeScore } from "@/lib/arcadeStorage"

const ICONS = ["🌙", "⭐", "🪐", "☁️", "🕯️", "📚", "🧸", "🎧"]

function shuffle(arr) {
  const a = [...arr]

  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = a[i]
    a[i] = a[j]
    a[j] = tmp
  }

  return a
}

function buildDeck() {
  return shuffle([...ICONS, ...ICONS]).map((icon, i) => ({
    id: i,
    icon,
    flipped: false,
    matched: false,
  }))
}

export default function MemoryGame() {
  const [deck, setDeck] = useState(buildDeck)
  const [open, setOpen] = useState([])
  const [moves, setMoves] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(false)
  const [best, setBest] = useState(() => readScore(ARCADE_KEYS.memory))
  const [locked, setLocked] = useState(false)
  const flipTimeoutRef = useRef(null)

  const solved = deck.every((card) => card.matched)

  function reset() {
    clearTimeout(flipTimeoutRef.current)
    setDeck(buildDeck())
    setOpen([])
    setMoves(0)
    setSeconds(0)
    setRunning(true)
    setLocked(false)
  }

  function flip(index) {
    if (locked || open.length === 2) return
    if (deck[index].flipped || deck[index].matched) return

    if (!running) setRunning(true)

    const nextDeck = deck.map((card, i) =>
      i === index ? { ...card, flipped: true } : card
    )
    const nextOpen = [...open, index]

    setDeck(nextDeck)
    setOpen(nextOpen)

    if (nextOpen.length === 2) {
      setLocked(true)
      setMoves((m) => m + 1)

      const [a, b] = nextOpen
      const matched = nextDeck[a].icon === nextDeck[b].icon

      flipTimeoutRef.current = setTimeout(() => {
        setDeck((d) =>
          d.map((card, i) =>
            i === a || i === b ? { ...card, matched, flipped: matched } : card
          )
        )

        setOpen([])
        setLocked(false)
      }, matched ? 350 : 700)
    }
  }

  useEffect(() => () => clearTimeout(flipTimeoutRef.current), [])

  useEffect(() => {
    if (!running || solved) return

    const interval = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(interval)
  }, [running, solved])

  useEffect(() => {
    if (solved) setRunning(false)

    if (solved && moves > 0 && (best === 0 || moves < best)) {
      setBest(moves)
      writeScore(ARCADE_KEYS.memory, moves)
    }
  }, [solved])

  return (
    <div className={styles.gameArea}>
      <div className={styles.scoreRow}>
        <span>moves {moves}</span>
        <span>time {seconds}s</span>
        <span>best {best || "-"}</span>
      </div>

      <div className={styles.board}>
      <div className={styles.memoryGrid}>
        {deck.map((card, i) => {
          const isOpen = card.flipped || card.matched

          return (
            <button
              key={card.id}
              className={
                card.matched
                  ? styles.memoryCardMatched
                  : isOpen
                    ? styles.memoryCardOpen
                    : styles.memoryCard
              }
              onClick={() => flip(i)}
              aria-label={isOpen ? card.icon : "hidden card"}
            >
              {isOpen ? card.icon : ""}
            </button>
          )
        })}
      </div>
      </div>

      <div className={styles.side}>
      {solved && (
        <p className={`${styles.statusText} ${styles.statusGood}`}>
          solved in {moves} moves, {seconds}s
        </p>
      )}

      <button className={styles.primaryAction} onClick={reset}>
        reset
      </button>
      </div>
    </div>
  )
}
