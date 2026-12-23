"use client"

import { useEffect, useRef, useState } from "react"
import styles from "../ArcadeModal.module.css"
import { ARCADE_KEYS, readScore, writeScore, readList, writeJson } from "@/lib/arcadeStorage"

export default function ReactionGame() {
  const [state, setState] = useState("idle")
  const [message, setMessage] = useState("press start when ready")
  const [last, setLast] = useState(null)
  const [best, setBest] = useState(() => readScore(ARCADE_KEYS.reaction))
  const [history, setHistory] = useState(() => readList(ARCADE_KEYS.reactionHistory))
  const startTimeRef = useRef(null)
  const timeoutRef = useRef(null)

  const average =
    history.length > 0 ? Math.round(history.reduce((a, b) => a + b, 0) / history.length) : null

  function start() {
    setState("waiting")
    setMessage("wait for green")
    const delay = 800 + Math.random() * 2200
    timeoutRef.current = setTimeout(() => {
      startTimeRef.current = performance.now()
      setState("go")
      setMessage("click now")
    }, delay)
  }

  function handleClick() {
    if (state === "waiting") {
      clearTimeout(timeoutRef.current)
      setState("idle")
      setMessage("too soon, try again")
      return
    }

    if (state === "go") {
      const reaction = Math.round(performance.now() - startTimeRef.current)
      setState("idle")
      setLast(reaction)
      setMessage("reaction time " + reaction + " ms")

      if (best === 0 || reaction < best) {
        setBest(reaction)
        writeScore(ARCADE_KEYS.reaction, reaction)
      }

      const nextHistory = [...history, reaction].slice(-5)
      setHistory(nextHistory)
      writeJson(ARCADE_KEYS.reactionHistory, nextHistory)
    }
  }

  useEffect(() => () => clearTimeout(timeoutRef.current), [])

  return (
    <div className={styles.gameArea}>
      <div className={styles.scoreRow}>
        <span>last {last ? last + " ms" : "-"}</span>
        <span>avg {average ? average + " ms" : "-"}</span>
        <span>best {best ? best + " ms" : "-"}</span>
      </div>

      <div className={`${styles.board} ${styles.boardWide}`}>
      <div
        className={`${styles.reactionBox} ${state === "go" ? styles.reactionGo : ""}`}
        style={{ background: state === "go" ? "var(--arcade-good)" : "rgba(141, 173, 255, 0.16)" }}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault()
            handleClick()
          }
        }}
      >
        {message}
      </div>
      </div>

      <div className={styles.side}>
      <button className={styles.primaryAction} onClick={start} disabled={state === "waiting"}>
        start
      </button>
      </div>
    </div>
  )
}
