"use client"

import { useEffect, useRef, useState } from "react"
import styles from "../ArcadeModal.module.css"
import useSwipe from "../useSwipe"
import { ARCADE_KEYS, readScore, writeScore } from "@/lib/arcadeStorage"

const SIZE = 4

function emptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0))
}

function addRandomTile(grid) {
  const empties = []

  grid.forEach((row, r) =>
    row.forEach((val, c) => {
      if (val === 0) empties.push([r, c])
    })
  )

  if (empties.length === 0) return grid

  const [r, c] = empties[Math.floor(Math.random() * empties.length)]
  const next = grid.map((row) => [...row])

  next[r][c] = Math.random() < 0.9 ? 2 : 4

  return next
}

function slideRow(row) {
  const filtered = row.filter((v) => v !== 0)
  let gained = 0

  for (let i = 0; i < filtered.length - 1; i++) {
    if (filtered[i] === filtered[i + 1]) {
      filtered[i] *= 2
      gained += filtered[i]
      filtered[i + 1] = 0
    }
  }

  const merged = filtered.filter((v) => v !== 0)

  while (merged.length < SIZE) merged.push(0)

  return { row: merged, gained }
}

function rotateGrid(grid) {
  const next = emptyGrid()

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      next[c][SIZE - 1 - r] = grid[r][c]
    }
  }

  return next
}

function moveLeft(grid) {
  let gained = 0

  const next = grid.map((row) => {
    const result = slideRow(row)
    gained += result.gained
    return result.row
  })

  return { grid: next, gained }
}

function moveGrid(grid, dir) {
  const rotations = { left: 0, down: 1, right: 2, up: 3 }[dir]

  let rotated = grid
  for (let i = 0; i < rotations; i++) rotated = rotateGrid(rotated)

  const { grid: moved, gained } = moveLeft(rotated)

  let result = moved
  for (let i = 0; i < (4 - rotations) % 4; i++) result = rotateGrid(result)

  return { grid: result, gained }
}

function gridsEqual(a, b) {
  return a.every((row, r) => row.every((val, c) => val === b[r][c]))
}

function canMove(grid) {
  if (grid.some((row) => row.some((v) => v === 0))) return true

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const val = grid[r][c]

      if (c < SIZE - 1 && grid[r][c + 1] === val) return true
      if (r < SIZE - 1 && grid[r + 1][c] === val) return true
    }
  }

  return false
}

const KEY_DIRS = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
}

const newGrid = () => addRandomTile(addRandomTile(emptyGrid()))

export default function Game2048() {
  const [grid, setGrid] = useState(newGrid)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => readScore(ARCADE_KEYS.game2048))
  const [over, setOver] = useState(false)
  const [won, setWon] = useState(false)

  function move(dir) {
    if (over) return

    const { grid: next, gained } = moveGrid(grid, dir)

    if (gridsEqual(next, grid)) return

    const withTile = addRandomTile(next)
    const total = score + gained

    setGrid(withTile)
    setScore(total)

    if (total > best) {
      setBest(total)
      writeScore(ARCADE_KEYS.game2048, total)
    }

    if (withTile.some((row) => row.some((v) => v === 2048))) setWon(true)
    if (!canMove(withTile)) setOver(true)
  }

  function restart() {
    setGrid(newGrid())
    setScore(0)
    setOver(false)
    setWon(false)
  }

  // Keep the latest move() reachable from a single stable key listener.
  const moveRef = useRef(move)
  moveRef.current = move

  useEffect(() => {
    function handleKey(e) {
      const dir = KEY_DIRS[e.key]
      if (!dir) return

      e.preventDefault()
      moveRef.current(dir)
    }

    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [])

  const swipe = useSwipe((dir) => moveRef.current(dir))

  return (
    <div className={styles.gameArea}>
      <div className={styles.scoreRow}>
        <span>score <b key={score} className={styles.bump}>{score}</b></span>
        <span>best {best}</span>
      </div>

      <div className={styles.board}>
      <div className={styles.grid2048} {...swipe}>
        {grid.map((row, r) =>
          row.map((val, c) => (
            <div
              key={r + "-" + c + "-" + val}
              className={val ? `${styles.tile2048} ${styles.tilePop}` : styles.tile2048}
              data-value={val || ""}
            >
              {val || ""}
            </div>
          ))
        )}
      </div>
      </div>

      <div className={styles.side}>
      {won && !over && <p className={`${styles.statusText} ${styles.statusGood}`}>you reached 2048</p>}
      {over && <p className={`${styles.statusText} ${styles.statusBad}`}>no more moves</p>}

      <button className={styles.primaryAction} onClick={restart}>
        restart
      </button>
      </div>
    </div>
  )
}
