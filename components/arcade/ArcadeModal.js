"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import Modal from "@/components/shared/Modal"
import styles from "./ArcadeModal.module.css"
import { arcadeGames } from "@/lib/rooms"
import { getBestLabel } from "@/lib/arcadeStorage"
import { GAME_ICONS } from "./icons"

function Loading() {
  return <p className={styles.hintText}>loading...</p>
}

const loadGame = (loader) => dynamic(loader, { ssr: false, loading: Loading })

const GAME_COMPONENTS = {
  reaction: loadGame(() => import("./games/ReactionGame")),
  snake: loadGame(() => import("./games/SnakeGame")),
  memory: loadGame(() => import("./games/MemoryGame")),
  "2048": loadGame(() => import("./games/Game2048")),
  tictactoe: loadGame(() => import("./games/TicTacToeGame")),
  stack: loadGame(() => import("./games/StackGame")),
}

export default function ArcadeModal({ onClose }) {
  const [activeGame, setActiveGame] = useState(null)
  const [isBooted, setIsBooted] = useState(false)
  // Best-score labels read localStorage, so compute them after mount and on each return to the menu.
  const [bestLabels, setBestLabels] = useState({})

  useEffect(() => {
    const timeout = setTimeout(() => setIsBooted(true), 220)
    return () => clearTimeout(timeout)
  }, [])

  useEffect(() => {
    if (activeGame) return

    const labels = {}
    arcadeGames.forEach((game) => {
      labels[game.id] = getBestLabel(game.id)
    })
    setBestLabels(labels)
  }, [activeGame])

  const activeInfo = arcadeGames.find((game) => game.id === activeGame)
  const ActiveComponent = activeGame ? GAME_COMPONENTS[activeGame] : null
  const ActiveIcon = activeGame ? GAME_ICONS[activeGame] : null

  const cabinetClass = [
    styles.cabinet,
    isBooted ? styles.cabinetReady : "",
    activeInfo ? styles.cabinetPlay : "",
  ]
    .join(" ")
    .trim()

  return (
    <Modal title="Arcade Corner" onClose={onClose} closeDelay={0} compact>
      <div className={cabinetClass}>
        {!activeInfo && (
          <div className={styles.screenShell}>
            <div className={styles.gameHeaderRow}>
              <span className={styles.gameMarker}>select a game</span>
              <span className={styles.gameMarkerAccent}>v3</span>
            </div>

            <div className={styles.menuGrid}>
              {arcadeGames.map((game) => {
                const Icon = GAME_ICONS[game.id]

                return (
                  <button
                    key={game.id}
                    className={styles.menuCard}
                    onClick={() => setActiveGame(game.id)}
                  >
                    {Icon && <Icon className={styles.menuIcon} />}
                    <span className={styles.menuTitle}>{game.title}</span>
                    <span className={styles.menuBest}>{bestLabels[game.id]}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {activeInfo && ActiveComponent && (
          <div className={`${styles.screenShell} ${styles.screenShellPlay}`}>
            <div className={styles.playHeader}>
              <button
                className={styles.backButton}
                onClick={() => setActiveGame(null)}
                aria-label="Back to game menu"
                title="Back"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>

              <div className={styles.playInfo}>
                <span className={styles.playTitle}>
                  {ActiveIcon && <ActiveIcon className={styles.playIcon} />}
                  {activeInfo.title}
                </span>
                <p className={styles.descriptionText}>{activeInfo.description}</p>
              </div>
            </div>

            <div key={activeGame} className={styles.gameFade}>
              <ActiveComponent />
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
