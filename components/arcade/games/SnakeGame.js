"use client"

import { useEffect, useRef, useState } from "react"
import styles from "../ArcadeModal.module.css"
import useSwipe from "../useSwipe"
import { ARCADE_KEYS, readScore, writeScore } from "@/lib/arcadeStorage"
import { prepareCanvas, readVar } from "../canvasUtils"

const GRID = 14
const CELL = 22
const SIZE = GRID * CELL

const DIRS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

const KEY_DIRS = {
  ArrowUp: "up",
  w: "up",
  ArrowDown: "down",
  s: "down",
  ArrowLeft: "left",
  a: "left",
  ArrowRight: "right",
  d: "right",
}

function spawnFood(snake) {
  let pos

  do {
    pos = {
      x: Math.floor(Math.random() * GRID),
      y: Math.floor(Math.random() * GRID),
    }
  } while (snake.some((s) => s.x === pos.x && s.y === pos.y))

  return pos
}

export default function SnakeGame() {
  const canvasRef = useRef(null)
  const stateRef = useRef(null)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => readScore(ARCADE_KEYS.snake))
  const [status, setStatus] = useState("ready")

  function resetState() {
    const mid = Math.floor(GRID / 2)
    const snake = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
    ]

    stateRef.current = {
      snake,
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: spawnFood(snake),
    }
  }

  function draw() {
    const canvas = canvasRef.current
    if (!canvas || !stateRef.current) return

    const ctx = prepareCanvas(canvas, SIZE, SIZE)
    const s = stateRef.current

    ctx.fillStyle = readVar(canvas, "--arcade-screen", "#101828")
    ctx.fillRect(0, 0, SIZE, SIZE)

    ctx.strokeStyle = readVar(canvas, "--arcade-screen-line", "rgba(145,180,255,0.15)")

    ctx.beginPath()
    for (let i = 1; i < GRID; i++) {
      ctx.moveTo(i * CELL, 0)
      ctx.lineTo(i * CELL, SIZE)
      ctx.moveTo(0, i * CELL)
      ctx.lineTo(SIZE, i * CELL)
    }
    ctx.stroke()

    ctx.fillStyle = readVar(canvas, "--arcade-accent", "#ebad47")
    ctx.beginPath()
    ctx.arc(s.food.x * CELL + CELL / 2, s.food.y * CELL + CELL / 2, CELL / 2 - 3, 0, Math.PI * 2)
    ctx.fill()

    const headColor = readVar(canvas, "--arcade-text", "#edf4ff")
    const bodyColor = readVar(canvas, "--arcade-body", "#7dc2bf")

    s.snake.forEach((seg, i) => {
      ctx.fillStyle = i === 0 ? headColor : bodyColor
      ctx.fillRect(seg.x * CELL + 1, seg.y * CELL + 1, CELL - 2, CELL - 2)
    })
  }

  function setDirection(name) {
    const s = stateRef.current
    if (!s) return

    const [x, y] = DIRS[name]
    if (s.dir.x === -x && s.dir.y === -y) return
    s.nextDir = { x, y }
  }

  function tick() {
    const s = stateRef.current

    s.dir = s.nextDir

    const head = {
      x: s.snake[0].x + s.dir.x,
      y: s.snake[0].y + s.dir.y,
    }

    const hitWall = head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID
    const hitSelf = s.snake.some((seg) => seg.x === head.x && seg.y === head.y)

    if (hitWall || hitSelf) {
      setStatus("over")
      return
    }

    s.snake.unshift(head)

    if (head.x === s.food.x && head.y === s.food.y) {
      setScore((prev) => prev + 1)
      s.food = spawnFood(s.snake)
    } else {
      s.snake.pop()
    }

    draw()
  }

  function start() {
    // Resume keeps the current snake; anything else starts fresh.
    if (status !== "paused") {
      resetState()
      setScore(0)
      draw()
    }

    setStatus("running")
  }

  useEffect(() => {
    resetState()
    draw()
  }, [])

  useEffect(() => {
    if (status !== "running") return

    const speed = Math.max(70, 130 - score * 2)
    const interval = setInterval(tick, speed)

    return () => clearInterval(interval)
  }, [status, score])

  useEffect(() => {
    if (score > best) {
      setBest(score)
      writeScore(ARCADE_KEYS.snake, score)
    }
  }, [score])

  useEffect(() => {
    function handlePauseOnHide() {
      if (document.hidden) {
        setStatus((prev) => (prev === "running" ? "paused" : prev))
      }
    }

    document.addEventListener("visibilitychange", handlePauseOnHide)
    return () => document.removeEventListener("visibilitychange", handlePauseOnHide)
  }, [])

  useEffect(() => {
    function handleKey(e) {
      const dir = KEY_DIRS[e.key]
      if (!dir) return

      e.preventDefault()
      setDirection(dir)
    }

    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [])

  const swipe = useSwipe(setDirection)

  return (
    <div className={styles.gameArea}>
      <div className={styles.scoreRow}>
        <span>score <b key={score} className={styles.bump}>{score}</b></span>
        <span>best {best}</span>
      </div>

      <div className={styles.board}>
        <canvas
          ref={canvasRef}
          className={styles.snakeCanvas}
          {...swipe}
        />
      </div>

      <div className={styles.side}>
      <div className={styles.dpad} aria-label="direction controls">
        {[
          ["up", "▲"],
          ["left", "◀"],
          ["right", "▶"],
          ["down", "▼"],
        ].map(([dir, glyph]) => (
          <button
            key={dir}
            className={`${styles.dpadButton} ${styles["dpad_" + dir]}`}
            aria-label={dir}
            onPointerDown={(e) => {
              e.preventDefault()
              setDirection(dir)
            }}
          >
            {glyph}
          </button>
        ))}
      </div>

      {status !== "running" && (
        <button className={styles.primaryAction} onClick={start}>
          {status === "over" ? "play again" : status === "paused" ? "resume" : "start"}
        </button>
      )}

      {status === "over" && <p className={`${styles.statusText} ${styles.statusBad}`}>game over</p>}
      {status === "paused" && <p className={styles.statusText}>paused</p>}

      <p className={styles.hintText}>swipe or use arrow keys to steer</p>
      </div>
    </div>
  )
}
