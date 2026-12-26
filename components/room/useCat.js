"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { CAT_AWAY_MS, CAT_RETURN_MS, CAT_SOUNDS, INITIAL_CAT, petCat, returnCat } from "@/lib/cat"

const BUBBLE_MS = 2200
const SOUND_VOLUME = 0.6

// catRef is read by the canvas loop every frame, reaction drives the bubble and hearts
export function useCat() {
  const catRef = useRef(INITIAL_CAT)
  const soundsRef = useRef({})
  const reactionIdRef = useRef(0)
  const bubbleTimerRef = useRef(null)
  const returnTimerRef = useRef(null)
  const [reaction, setReaction] = useState(null)

  const say = useCallback((bubble, hearts = false) => {
    clearTimeout(bubbleTimerRef.current)
    reactionIdRef.current += 1
    setReaction({ id: reactionIdRef.current, bubble, hearts })
    bubbleTimerRef.current = setTimeout(() => setReaction(null), BUBBLE_MS)
  }, [])

  useEffect(() => {
    const sounds = soundsRef.current
    for (const [name, src] of Object.entries(CAT_SOUNDS)) {
      const audio = new Audio(src)
      audio.preload = "auto"
      audio.volume = SOUND_VOLUME
      sounds[name] = audio
    }

    return () => {
      Object.values(sounds).forEach((audio) => audio.pause())
      clearTimeout(bubbleTimerRef.current)
      clearTimeout(returnTimerRef.current)
    }
  }, [])

  const playSound = useCallback((name) => {
    // one meow at a time
    Object.values(soundsRef.current).forEach((audio) => audio.pause())
    const audio = soundsRef.current[name]
    if (!audio) return
    audio.currentTime = 0
    audio.play().catch(() => {})
  }, [])

  const pet = useCallback(() => {
    const wasGone = catRef.current.mood === "gone"
    const { cat, sound, bubble, hearts } = petCat(catRef.current, performance.now())
    catRef.current = cat
    if (sound) playSound(sound)
    say(bubble, hearts)

    if (wasGone) return
    clearTimeout(returnTimerRef.current)
    if (cat.mood !== "gone") return

    returnTimerRef.current = setTimeout(() => {
      catRef.current = returnCat(performance.now())
      returnTimerRef.current = setTimeout(() => say("miss me? thought so."), CAT_RETURN_MS)
    }, CAT_AWAY_MS)
  }, [playSound, say])

  return { catRef, reaction, pet }
}
