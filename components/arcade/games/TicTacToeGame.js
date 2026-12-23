"use client"

import { useEffect, useRef, useState } from "react"
import styles from "../ArcadeModal.module.css"
import { ARCADE_KEYS, readStats, writeJson } from "@/lib/arcadeStorage"

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
]

function calculateWinner(cells) {
  for (const line of LINES) {
    const [a, b, c] = line

    if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) {
      return { winner: cells[a], line }
    }
  }

  return null
}

function pickComputerMove(cells) {
  const empties = cells.map((v, i) => (v ? null : i)).filter((v) => v !== null)

  for (const mark of ["O", "X"]) {
    for (const i of empties) {
      const copy = [...cells]
      copy[i] = mark

      if (calculateWinner(copy)?.winner === mark) return i
    }
  }

  if (cells[4] === null) return 4

  const corners = [0, 2, 6, 8].filter((i) => cells[i] === null)

  if (corners.length) {
    return corners[Math.floor(Math.random() * corners.length)]
  }

  return empties[Math.floor(Math.random() * empties.length)]
}

export default function TicTacToeGame() {
  const [cells, setCells] = useState(Array(9).fill(null))
  const [message, setMessage] = useState("your turn")
  const [winLine, setWinLine] = useState([])
  const [stats, setStats] = useState(() => readStats(ARCADE_KEYS.tictactoe))
  const [locked, setLocked] = useState(false)
  const computerTimeoutRef = useRef(null)
  const statsRef = useRef(stats)

  function updateStats(result) {
    const next = { ...statsRef.current, [result]: statsRef.current[result] + 1 }
    statsRef.current = next
    setStats(next)
    writeJson(ARCADE_KEYS.tictactoe, next)
  }

  function handleClick(i) {
    if (cells[i] || locked) return

    const next = [...cells]
    next[i] = "X"

    setCells(next)

    const result = calculateWinner(next)

    if (result) {
      setMessage("you win")
      setWinLine(result.line)
      updateStats("wins")
      setLocked(true)
      return
    }

    if (next.every((v) => v !== null)) {
      setMessage("draw")
      updateStats("draws")
      setLocked(true)
      return
    }

    setLocked(true)

    computerTimeoutRef.current = setTimeout(() => {
      const spot = pickComputerMove(next)
      const afterComputer = [...next]
      afterComputer[spot] = "O"

      setCells(afterComputer)

      const compResult = calculateWinner(afterComputer)

      if (compResult) {
        setMessage("computer wins")
        setWinLine(compResult.line)
        updateStats("losses")
      } else if (afterComputer.every((v) => v !== null)) {
        setMessage("draw")
        updateStats("draws")
      } else {
        setMessage("your turn")
        setLocked(false)
      }
    }, 450)
  }

  function reset() {
    setCells(Array(9).fill(null))
    setMessage("your turn")
    setWinLine([])
    setLocked(false)
  }

  const roundOver = message !== "your turn"

  useEffect(() => {
    if (!roundOver) return

    const timeout = setTimeout(reset, 1400)
    return () => clearTimeout(timeout)
  }, [roundOver, message])

  useEffect(() => () => clearTimeout(computerTimeoutRef.current), [])

  return (
    <div className={styles.gameArea}>
      <div className={styles.scoreRow}>
        <span>wins {stats.wins}</span>
        <span>losses {stats.losses}</span>
        <span>draws {stats.draws}</span>
      </div>

      <div className={styles.board}>
      <div className={styles.tttGrid}>
        {cells.map((val, i) => (
          <button
            key={i}
            className={
              winLine.includes(i)
                ? styles.tttCell + " " + styles.tttCellWin
                : styles.tttCell
            }
            data-mark={val || undefined}
            onClick={() => handleClick(i)}
            aria-label={"cell " + (i + 1) + (val ? ", " + val : ", empty")}
          >
            {val}
          </button>
        ))}
      </div>
      </div>

      <div className={styles.side}>
      <p
        className={`${styles.statusText} ${
          message === "you win" ? styles.statusGood : message === "computer wins" ? styles.statusBad : ""
        }`}
        aria-live="polite"
        key={message}
      >
        {message}
        {roundOver ? ", next round starting..." : ""}
      </p>
      </div>
    </div>
  )
}
