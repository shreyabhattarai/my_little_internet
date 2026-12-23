"use client"

import { useEffect, useRef, useState } from "react"
import styles from "../ArcadeModal.module.css"
import { ARCADE_KEYS, readScore, writeScore } from "@/lib/arcadeStorage"
import { prepareCanvas, readVar } from "../canvasUtils"

const WIDTH = 320
const HEIGHT = 260
const BLOCK_HEIGHT = 18
const BASE_WIDTH = 150

export default function StackGame() {
  const canvasRef = useRef(null)
  const animationRef = useRef(null)
  const stateRef = useRef(null)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(() => readScore(ARCADE_KEYS.stack))
  const [status, setStatus] = useState("ready")

  function createState() {
    stateRef.current = {
      blocks: [
        {
          x: (WIDTH - BASE_WIDTH) / 2,
          width: BASE_WIDTH,
          y: HEIGHT - BLOCK_HEIGHT,
        },
      ],
      moving: {
        x: 0,
        width: BASE_WIDTH,
        y: HEIGHT - BLOCK_HEIGHT * 2,
        direction: 1,
      },
      speed: 2.2,
    }
  }

  function draw() {
    const canvas = canvasRef.current
    const state = stateRef.current

    if (!canvas || !state) return

    const ctx = prepareCanvas(canvas, WIDTH, HEIGHT)

    ctx.fillStyle = readVar(canvas, "--arcade-screen", "#101828")
    ctx.fillRect(0, 0, WIDTH, HEIGHT)

    ctx.strokeStyle = readVar(canvas, "--arcade-screen-line", "rgba(145,180,255,0.15)")

    ctx.beginPath()
    for (let y = HEIGHT - BLOCK_HEIGHT; y > 0; y -= BLOCK_HEIGHT) {
      ctx.moveTo(0, y)
      ctx.lineTo(WIDTH, y)
    }
    ctx.stroke()

    const topColor = readVar(canvas, "--arcade-body", "#7dc2bf")
    const baseColor = readVar(canvas, "--arcade-accent", "#ebad47")

    state.blocks.forEach((block, index) => {
      ctx.fillStyle = index === state.blocks.length - 1 ? topColor : baseColor
      ctx.fillRect(block.x, block.y, block.width, BLOCK_HEIGHT - 2)
    })

    if (status === "running") {
      ctx.fillStyle = readVar(canvas, "--arcade-text", "#edf4ff")
      ctx.fillRect(state.moving.x, state.moving.y, state.moving.width, BLOCK_HEIGHT - 2)
    }
  }

  function animate() {
    const state = stateRef.current

    if (!state || status !== "running") return

    const moving = state.moving

    moving.x += moving.direction * state.speed

    if (moving.x <= 0) {
      moving.x = 0
      moving.direction = 1
    }

    if (moving.x + moving.width >= WIDTH) {
      moving.x = WIDTH - moving.width
      moving.direction = -1
    }

    draw()
    animationRef.current = requestAnimationFrame(animate)
  }

  function start() {
    cancelAnimationFrame(animationRef.current)

    createState()
    setScore(0)
    setStatus("running")
  }

  function drop() {
    if (status !== "running") return

    const state = stateRef.current
    const previous = state.blocks[state.blocks.length - 1]
    const moving = state.moving

    const left = Math.max(previous.x, moving.x)
    const right = Math.min(previous.x + previous.width, moving.x + moving.width)
    const overlap = right - left

    if (overlap <= 0) {
      setStatus("over")
      return
    }

    const nextScore = score + 1

    state.blocks.push({ x: left, width: overlap, y: moving.y })
    state.speed = Math.min(6.5, state.speed + 0.18)

    setScore(nextScore)

    if (nextScore > best) {
      setBest(nextScore)
      writeScore(ARCADE_KEYS.stack, nextScore)
    }

    state.moving = {
      x: moving.direction === 1 ? 0 : WIDTH - overlap,
      width: overlap,
      y: moving.y - BLOCK_HEIGHT,
      direction: moving.direction,
    }

    if (state.moving.y < BLOCK_HEIGHT) {
      const offset = BLOCK_HEIGHT - state.moving.y

      state.blocks = state.blocks.map((block) => ({ ...block, y: block.y + offset }))
      state.moving.y += offset
    }

    draw()
  }

  useEffect(() => {
    if (status !== "running") {
      cancelAnimationFrame(animationRef.current)
      draw()
      return
    }

    animationRef.current = requestAnimationFrame(animate)

    return () => cancelAnimationFrame(animationRef.current)
  }, [status, score])

  useEffect(() => {
    createState()
    draw()

    return () => cancelAnimationFrame(animationRef.current)
  }, [])

  useEffect(() => {
    function handleKey(e) {
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault()
        drop()
      }
    }

    window.addEventListener("keydown", handleKey)

    return () => window.removeEventListener("keydown", handleKey)
  }, [status, score, best])

  return (
    <div className={styles.gameArea}>
      <div className={styles.scoreRow}>
        <span>height <b key={score} className={styles.bump}>{score}</b></span>
        <span>best {best}</span>
      </div>

      <div className={styles.board}>
        <canvas
          ref={canvasRef}
          className={styles.stackCanvas}
          onPointerDown={drop}
        />
      </div>

      <div className={styles.side}>
      {status !== "running" && (
        <button className={styles.primaryAction} onClick={start}>
          {status === "over" ? "play again" : "start"}
        </button>
      )}

      {status === "over" && <p className={`${styles.statusText} ${styles.statusBad}`}>tower fell</p>}

      <p className={styles.hintText}>click or press space to stack</p>
      </div>
    </div>
  )
}
