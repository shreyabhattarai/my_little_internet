"use client"

import { useEffect, useRef, useState } from "react"
import styles from "./RoomLoader.module.css"

const CAPTIONS = [
  "lighting the diya…",
  "laying out the room…",
  "dusting the bookshelf…",
  "watering the plant…",
  "tuning the radio…",
  "waking the cat…",
  "almost home…"
]

const BLOOM_COUNT = 9
// the garland completes slightly before the hold ends, so the last bloom is seen
const GARLAND_LEAD_MS = 250

const EMBERS = [
  { x: -34, delay: 0, duration: 2.6, size: 3 },
  { x: 22, delay: 0.3, duration: 3.1, size: 2 },
  { x: -12, delay: 0.7, duration: 2.3, size: 4 },
  { x: 46, delay: 1.0, duration: 3.4, size: 3 },
  { x: -52, delay: 1.3, duration: 3.0, size: 2 },
  { x: 8, delay: 1.6, duration: 2.7, size: 3 },
  { x: 32, delay: 1.9, duration: 2.4, size: 2 },
  { x: -24, delay: 2.2, duration: 3.2, size: 3 }
]

// Trails real loading progress so fast loads still fill the scene gradually
function usePacedProgress(progress, holdMs) {
  const progressRef = useRef(progress)
  const holdRef = useRef(holdMs)
  const [paced, setPaced] = useState(0)
  progressRef.current = progress
  holdRef.current = holdMs

  useEffect(() => {
    const start = performance.now()
    let raf = null
    function tick(now) {
      const fillMs = Math.max(holdRef.current - GARLAND_LEAD_MS, 1)
      const next = Math.max(Math.min(progressRef.current, (now - start) / fillMs), 0)
      setPaced(Math.round(next * 100) / 100)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return paced
}

function Mandala() {
  return (
    <svg className={styles.mandala} viewBox="-100 -100 200 200" aria-hidden="true">
      <circle r="96" strokeDasharray="1 7" />
      <circle r="80" />
      {Array.from({ length: 16 }).map((_, i) => (
        <path key={i} d="M0 -80 C9 -86 7 -93 0 -96 C-7 -93 -9 -86 0 -80 Z" transform={`rotate(${i * 22.5})`} />
      ))}
      <circle r="66" strokeDasharray="4 6" />
    </svg>
  )
}

function Diya() {
  return (
    <svg className={styles.diya} viewBox="0 0 160 150" aria-hidden="true">
      <defs>
        <linearGradient id="diyaClay" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c4673a" />
          <stop offset="1" stopColor="#5e2a1c" />
        </linearGradient>
        <linearGradient id="diyaOuterFlame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5a1f" />
          <stop offset="1" stopColor="#ffb03a" />
        </linearGradient>
      </defs>
      <path d="M22 92 C26 122 52 136 80 136 C108 136 134 122 138 92 Z" fill="url(#diyaClay)" />
      <ellipse cx="80" cy="92" rx="58" ry="13" fill="#d98252" />
      <ellipse cx="80" cy="92" rx="48" ry="8.5" fill="#4a2012" />
      <ellipse cx="80" cy="91" rx="24" ry="4" fill="#ffb03a" opacity="0.35" />

      <g className={styles.flameGrow}>
        <g className={styles.flameFlicker}>
          <path d="M80 87 C62 78 63 56 80 20 C97 56 98 78 80 87 Z" fill="url(#diyaOuterFlame)" />
          <path d="M80 85 C69 78 70 63 80 41 C90 63 91 78 80 85 Z" fill="#ffd45c" />
          <path d="M80 83 C74 78 75 70 80 59 C85 70 86 78 80 83 Z" fill="#fff6d8" />
        </g>
      </g>
      <path d="M80 93 Q79 86 81 79" stroke="#2a150c" strokeWidth="2.5" strokeLinecap="round" fill="none" />

      <path d="M33 108 Q80 126 127 108" stroke="#f0b27a" strokeWidth="1.5" strokeDasharray="1 8" strokeLinecap="round" fill="none" />
    </svg>
  )
}

function Garland({ filled }) {
  return (
    <svg className={styles.garland} viewBox="0 0 216 40" aria-hidden="true">
      <path className={styles.thread} d="M4 12 Q108 40 212 12" />
      {Array.from({ length: BLOOM_COUNT }).map((_, i) => {
        const t = (i + 0.5) / BLOOM_COUNT
        const x = 4 + 208 * t
        const y = 12 + 56 * t * (1 - t)
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <g className={i < filled ? styles.bloom + " " + styles.bloomOpen : styles.bloom}>
              <circle r="7.5" className={styles.petalOuter} />
              <circle r="4.5" className={styles.petalInner} />
              <circle r="1.8" className={styles.petalCore} />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

export default function RoomLoader({ progress, holdMs, isLeaving, reducedMotion }) {
  const paced = usePacedProgress(progress, holdMs)
  const shown = isLeaving ? 1 : paced
  const caption = CAPTIONS[Math.min(Math.floor(shown * CAPTIONS.length), CAPTIONS.length - 1)]

  const className = [
    styles.overlay,
    isLeaving ? styles.leaving : "",
    reducedMotion ? styles.still : ""
  ].filter(Boolean).join(" ")

  return (
    <div className={className} style={{ "--progress": shown }} role="status" aria-live="polite">
      <span className="visually-hidden">Drawing assets</span>
      <div className={styles.glow} aria-hidden="true" />
      <Mandala />
      <div className={styles.om} aria-hidden="true">ॐ</div>
      <Diya />
      {!reducedMotion ? (
        <div className={styles.embers} aria-hidden="true">
          {EMBERS.map((ember, i) => (
            <span
              key={i}
              style={{
                width: ember.size,
                height: ember.size,
                animationDelay: `${ember.delay}s`,
                animationDuration: `${ember.duration}s`,
                "--drift": `${ember.x}px`
              }}
            />
          ))}
        </div>
      ) : null}
      <div className={styles.status} aria-hidden="true">
        <p className={styles.caption} key={caption}>{caption}</p>
        <Garland filled={Math.floor(shown * BLOOM_COUNT)} />
      </div>
      {!reducedMotion ? <div className={styles.burst} aria-hidden="true" /> : null}
    </div>
  )
}
