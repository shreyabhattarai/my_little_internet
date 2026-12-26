"use client"

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react"
import styles from "./RoomCanvas.module.css"
import SpeakerOverlay from "@/components/speaker/SpeakerOverlay"
import ComputerOverlay from "@/components/computer/ComputerOverlay"
import ArcadeModal from "@/components/arcade/ArcadeModal"
import {
  BACK_TO_ROOM_LABEL,
  clamp,
  computeCameraShift,
  FOCUS_EASING,
  FOCUS_TARGET_CENTER,
  FOCUS_TRANSITION_MS,
  getZoneCenter,
  resolveBackToRoomButtonStyle,
  resolveOverlayAnchorStyle,
  resolveSpeakerOverlayStyle,
  resolveWindowControlsStyle
} from "@/lib/cameraFocus"
import {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  MOVE_SPEED,
  ZONES,
  ROOM_DECOR,
  PHOTO_FRAME_VIEWPORT,
  TIME_TINTS,
  WINDOW_VIEWS,
  WINDOW_VIEWPORT
} from "@/lib/worldConfig"
import { persistentSpeakerPlayer } from "@/lib/speakerPlayer"
import RoomLoader from "./RoomLoader"
import CatReaction from "./CatReaction"
import { useCat } from "./useCat"
import { getCatPose } from "@/lib/cat"

const IMAGE_SOURCES = {
  room: "/images/assets/room.png",
  desk: "/images/assets/desk.png",
  computer: "/images/assets/computer.png",
  bookshelf: "/images/assets/bookshelf.png",
  // Future addition:
  // bed: "/images/assets/bed.png",
  // wardrobe: "/images/assets/wardrobe.png",
  chair: "/images/assets/chair.png",
  plant: "/images/assets/plant.png",
  cat: "/images/assets/cat.png",
  arcade: "/images/assets/console.png",
  speaker: "/images/assets/radio.png",
  photoFrame: "/images/assets/photo_frame.png",
  windowFrame: "/images/assets/window_frame.png"
}

// Future addition:
// const PLACEHOLDER_ZONE_IDS = new Set(["counter", "drawer", "brainrot"])
const PLACEHOLDER_ZONE_IDS = new Set([])

const DECOR = ROOM_DECOR.map((item) => ({
  ...item,
  src: IMAGE_SOURCES[item.id]
}))

function getComputerFocusCenter(zone, fallbackCenter) {
  if (!zone) return fallbackCenter
  const rect = getComputerScreenWorldRect(zone)
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

function getComputerScreenWorldRect(zone) {
  const f = COMPUTER_SCREEN_FRACTION
  return {
    x: zone.x + zone.width * f.left,
    y: zone.y + zone.height * f.top,
    width: zone.width * (f.right - f.left),
    height: zone.height * (f.bottom - f.top)
  }
}

// Zoom the camera until the monitor glass fills most of the viewport without overflowing it
function getComputerFocusZoom(zone, screenSize) {
  if (!zone) return COMPUTER_FOCUS_MIN_SCALE
  const rect = getComputerScreenWorldRect(zone)
  const cover = Math.max(screenSize.width / WORLD_WIDTH, screenSize.height / WORLD_HEIGHT)
  const fitWidth = (COMPUTER_SCREEN_MAX_WIDTH_RATIO * screenSize.width) / (rect.width * cover)
  const fitHeight = (COMPUTER_SCREEN_MAX_HEIGHT_RATIO * screenSize.height) / (rect.height * cover)
  return clamp(Math.min(fitWidth, fitHeight), COMPUTER_FOCUS_MIN_SCALE, COMPUTER_FOCUS_MAX_SCALE)
}

const SPEAKER_ZONE_ID = "musicArea"
const COMPUTER_ZONE_ID = "computer"
const PHOTO_FRAME_ZONE_ID = "photoFrame"
const WINDOW_ZONE_ID = "window"
const ARCADE_ZONE_ID = "arcade"
const DESK_ZONE_ID = "desk"
const CAT_ZONE_ID = "cat"
// where the paws are inside cat.png, as a fraction of its height
const CAT_FEET_FRACTION = 0.89
const SPEAKER_FOCUS_SCALE = 2.1
const COMPUTER_FOCUS_MIN_SCALE = 3
const COMPUTER_FOCUS_MAX_SCALE = 6
// Where the monitor glass sits inside computer.png, as fractions of the image
const COMPUTER_SCREEN_FRACTION = Object.freeze({ left: 0.1224, right: 0.8776, top: 0.16, bottom: 0.576 })
// Share of the viewport the monitor glass may fill when focused
const COMPUTER_SCREEN_MAX_WIDTH_RATIO = 0.8
const COMPUTER_SCREEN_MAX_HEIGHT_RATIO = 0.68
// The fake desktop is laid out at this width, then scaled to fit the glass
const COMPUTER_DESIGN_WIDTH = 800
const ARCADE_FOCUS_SCALE = 2.65
const PHOTO_FRAME_FOCUS_SCALE = 2.45
const WINDOW_FOCUS_SCALE = 2.45
const WINDOW_OPTIONS = ["day", "dusk", "night"]
const MOBILE_ROTATE_MAX_WIDTH = 599
const CAMERA_PAN_SPEED = MOVE_SPEED
const PHOTO_FRAME_DISPLAY_SRC = "/images/family/all_family.jpg"

// zoom floor applied to every device so there is always room to pan or parallax
const MIN_ZOOM_ALL_DEVICES = 1.06
// how far the pointer can nudge the camera, in world pixels, kept small on purpose
const POINTER_PARALLAX_STRENGTH = 46
// smoothing factor for parallax easing, lower is smoother and slower
const PARALLAX_LERP = 0.10
// loader stays up at least this long, longer on the first visit of a session so the scene can play
const FIRST_VISIT_LOADER_MS = 1800
const REPEAT_VISIT_LOADER_MS = 500
const LOADER_SEEN_STORAGE_KEY = "mli-loader-seen"
// how long the loader exit css transition runs, keep in sync with RoomLoader.module.css
const LOADER_EXIT_MS = 900

function getDeviceZoom(width, height) {
  if (width > 1366) return MIN_ZOOM_ALL_DEVICES

  // Compute zoom from room-to-screen ratios and stop once either axis is matched.
  const zoomToMatchAxis = Math.min(WORLD_WIDTH / width, WORLD_HEIGHT / height)
  return clamp(zoomToMatchAxis, MIN_ZOOM_ALL_DEVICES, 1.24)
}

// storage can be blocked, in which case every visit counts as the first
function getLoaderHoldMs() {
  try {
    return window.sessionStorage.getItem(LOADER_SEEN_STORAGE_KEY) ? REPEAT_VISIT_LOADER_MS : FIRST_VISIT_LOADER_MS
  } catch {
    return FIRST_VISIT_LOADER_MS
  }
}

function markLoaderSeen() {
  try {
    window.sessionStorage.setItem(LOADER_SEEN_STORAGE_KEY, "true")
  } catch {
    // nothing to remember without storage
  }
}

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

function drawImageCover(ctx, image, dx, dy, dWidth, dHeight) {
  const srcW = image.width
  const srcH = image.height
  if (!srcW || !srcH) return

  const srcRatio = srcW / srcH
  const destRatio = dWidth / dHeight

  let sx = 0
  let sy = 0
  let sWidth = srcW
  let sHeight = srcH

  if (srcRatio > destRatio) {
    sWidth = srcH * destRatio
    sx = (srcW - sWidth) / 2
  } else if (srcRatio < destRatio) {
    sHeight = srcW / destRatio
    sy = (srcH - sHeight) / 2
  }

  ctx.drawImage(image, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight)
}

function drawCat(ctx, image, item, pose) {
  const pivotX = item.x + item.width / 2
  const pivotY = item.y + item.height * CAT_FEET_FRACTION

  ctx.save()
  if (pose.peeking) {
    // hide whatever is below the desk surface so the cat rises from behind it
    ctx.beginPath()
    ctx.rect(item.x - item.width, item.y - item.height, item.width * 3, pivotY - item.y + item.height)
    ctx.clip()
  }
  ctx.globalAlpha = pose.alpha
  ctx.translate(pivotX + pose.x, pivotY + pose.y)
  ctx.rotate(pose.rotation)
  ctx.scale(pose.scaleX, pose.scaleY)
  ctx.drawImage(image, item.x - pivotX, item.y - pivotY, item.width, item.height)
  ctx.restore()
}

function pointInZone(x, y, zone) {
  return x >= zone.x && x <= zone.x + zone.width && y >= zone.y && y <= zone.y + zone.height
}

function hasFocusedComponent({
  speakerFocused,
  speakerClosing,
  computerFocused,
  computerClosing,
  photoFrameFocused,
  photoFrameClosing,
  windowFocused,
  windowClosing,
  arcadeFocused,
  arcadeClosing
}) {
  return (
    speakerFocused ||
    speakerClosing ||
    computerFocused ||
    computerClosing ||
    photoFrameFocused ||
    photoFrameClosing ||
    windowFocused ||
    windowClosing ||
    arcadeFocused ||
    arcadeClosing
  )
}

export default function RoomCanvas({ onZoneModal, onZoneUseless, period = "day", reducedMotion, onReady, onOverridePeriod }) {
  const canvasRef = useRef(null)
  const wrapperRef = useRef(null)
  const stageRef = useRef(null)
  const posRef = useRef({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 })
  const hasInteractedRef = useRef(false)
  const dragRef = useRef({ active: false, moved: false, pointerId: null, lastX: 0, lastY: 0 })
  const pointerParallaxRef = useRef({ x: 0, y: 0 })
  const pointerParallaxTargetRef = useRef({ x: 0, y: 0 })
  const speakerCloseTimerRef = useRef(null)
  const computerCloseTimerRef = useRef(null)
  const photoFrameCloseTimerRef = useRef(null)
  const windowCloseTimerRef = useRef(null)
  const arcadeCloseTimerRef = useRef(null)
  const focusReturnRef = useRef({ x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 })
  const keysRef = useRef({})
  const imagesRef = useRef({})
  const hasNotifiedReadyRef = useRef(false)
  const { catRef, reaction: catReaction, pet } = useCat()
  // bump this to force a re-render when camera position changes outside react state
  const [, forceRender] = useReducer((n) => n + 1, 0)
  const [assetsReady, setAssetsReady] = useState(false)
  const [loaderVisible, setLoaderVisible] = useState(true)
  const [loadProgress, setLoadProgress] = useState(0)
  const [loaderHoldMs, setLoaderHoldMs] = useState(FIRST_VISIT_LOADER_MS)
  const [speakerFocused, setSpeakerFocused] = useState(false)
  const [showSpeakerOverlay, setShowSpeakerOverlay] = useState(false)
  const [speakerClosing, setSpeakerClosing] = useState(false)
  const [computerFocused, setComputerFocused] = useState(false)
  const [showComputerOverlay, setShowComputerOverlay] = useState(false)
  const [computerClosing, setComputerClosing] = useState(false)
  const [photoFrameFocused, setPhotoFrameFocused] = useState(false)
  const [photoFrameClosing, setPhotoFrameClosing] = useState(false)
  const [windowFocused, setWindowFocused] = useState(false)
  const [windowClosing, setWindowClosing] = useState(false)
  const [arcadeFocused, setArcadeFocused] = useState(false)
  const [showArcadeOverlay, setShowArcadeOverlay] = useState(false)
  const [arcadeClosing, setArcadeClosing] = useState(false)
  const [isSpeakerPlaying, setIsSpeakerPlaying] = useState(false)
  const [viewportSize, setViewportSize] = useState({ width: WORLD_WIDTH, height: WORLD_HEIGHT })
  const [screenSize, setScreenSize] = useState({ width: WORLD_WIDTH, height: WORLD_HEIGHT })
  const previousCameraSizeRef = useRef({ screenSize, viewportSize })
  const isCameraResizing =
    previousCameraSizeRef.current.screenSize !== screenSize ||
    previousCameraSizeRef.current.viewportSize !== viewportSize

  useEffect(() => {
    previousCameraSizeRef.current = { screenSize, viewportSize }
  }, [screenSize, viewportSize])

  const speakerZone = ZONES.find((zone) => zone.id === SPEAKER_ZONE_ID)
  const computerZone = ZONES.find((zone) => zone.id === COMPUTER_ZONE_ID)
  const photoFrameZone = ZONES.find((zone) => zone.id === PHOTO_FRAME_ZONE_ID)
  const windowZone = ZONES.find((zone) => zone.id === WINDOW_ZONE_ID)
  const arcadeZone = ZONES.find((zone) => zone.id === ARCADE_ZONE_ID)
  const deskZone = ZONES.find((zone) => zone.id === DESK_ZONE_ID)
  const deskCenter = useMemo(
    () =>
      deskZone
        ? {
            x: deskZone.x + deskZone.width / 2,
            y: deskZone.y + deskZone.height / 2
          }
        : { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
    [deskZone]
  )

  useEffect(() => {
    if (!hasInteractedRef.current) {
      posRef.current = { ...deskCenter }
    }
  }, [deskCenter])

  const triggerZone = useCallback(
    (zone) => {
      if (zone.id === SPEAKER_ZONE_ID) {
        if (photoFrameCloseTimerRef.current) {
          clearTimeout(photoFrameCloseTimerRef.current)
          photoFrameCloseTimerRef.current = null
        }
        if (speakerCloseTimerRef.current) {
          clearTimeout(speakerCloseTimerRef.current)
          speakerCloseTimerRef.current = null
        }
        if (computerCloseTimerRef.current) {
          clearTimeout(computerCloseTimerRef.current)
          computerCloseTimerRef.current = null
        }
        focusReturnRef.current = { ...posRef.current }
        setComputerFocused(false)
        setShowComputerOverlay(false)
        setComputerClosing(false)
        setPhotoFrameFocused(false)
        setPhotoFrameClosing(false)
        setSpeakerClosing(false)
        setSpeakerFocused(true)
        return
      }
      if (zone.id === COMPUTER_ZONE_ID) {
        if (photoFrameCloseTimerRef.current) {
          clearTimeout(photoFrameCloseTimerRef.current)
          photoFrameCloseTimerRef.current = null
        }
        if (computerCloseTimerRef.current) {
          clearTimeout(computerCloseTimerRef.current)
          computerCloseTimerRef.current = null
        }
        if (speakerCloseTimerRef.current) {
          clearTimeout(speakerCloseTimerRef.current)
          speakerCloseTimerRef.current = null
        }
        focusReturnRef.current = { ...posRef.current }
        setSpeakerFocused(false)
        setShowSpeakerOverlay(false)
        setSpeakerClosing(false)
        setComputerClosing(false)
        setShowComputerOverlay(false)
        setPhotoFrameFocused(false)
        setPhotoFrameClosing(false)
        setComputerFocused(true)
        return
      }
      if (zone.id === PHOTO_FRAME_ZONE_ID) {
        if (speakerCloseTimerRef.current) {
          clearTimeout(speakerCloseTimerRef.current)
          speakerCloseTimerRef.current = null
        }
        if (computerCloseTimerRef.current) {
          clearTimeout(computerCloseTimerRef.current)
          computerCloseTimerRef.current = null
        }
        if (arcadeCloseTimerRef.current) {
          clearTimeout(arcadeCloseTimerRef.current)
          arcadeCloseTimerRef.current = null
        }
        if (photoFrameCloseTimerRef.current) {
          clearTimeout(photoFrameCloseTimerRef.current)
          photoFrameCloseTimerRef.current = null
        }

        focusReturnRef.current = { ...posRef.current }
        setSpeakerFocused(false)
        setShowSpeakerOverlay(false)
        setSpeakerClosing(false)
        setComputerFocused(false)
        setShowComputerOverlay(false)
        setComputerClosing(false)
        setArcadeFocused(false)
        setShowArcadeOverlay(false)
        setArcadeClosing(false)
        setWindowFocused(false)
        setWindowClosing(false)
        setPhotoFrameClosing(false)
        setPhotoFrameFocused(true)
        return
      }
      if (zone.id === WINDOW_ZONE_ID) {
        if (speakerCloseTimerRef.current) {
          clearTimeout(speakerCloseTimerRef.current)
          speakerCloseTimerRef.current = null
        }
        if (computerCloseTimerRef.current) {
          clearTimeout(computerCloseTimerRef.current)
          computerCloseTimerRef.current = null
        }
        if (photoFrameCloseTimerRef.current) {
          clearTimeout(photoFrameCloseTimerRef.current)
          photoFrameCloseTimerRef.current = null
        }
        if (arcadeCloseTimerRef.current) {
          clearTimeout(arcadeCloseTimerRef.current)
          arcadeCloseTimerRef.current = null
        }
        if (windowCloseTimerRef.current) {
          clearTimeout(windowCloseTimerRef.current)
          windowCloseTimerRef.current = null
        }

        focusReturnRef.current = { ...posRef.current }
        setSpeakerFocused(false)
        setShowSpeakerOverlay(false)
        setSpeakerClosing(false)
        setComputerFocused(false)
        setShowComputerOverlay(false)
        setComputerClosing(false)
        setPhotoFrameFocused(false)
        setPhotoFrameClosing(false)
        setArcadeFocused(false)
        setShowArcadeOverlay(false)
        setArcadeClosing(false)
        setWindowClosing(false)
        setWindowFocused(true)
        return
      }
      if (zone.id === ARCADE_ZONE_ID) {
        if (speakerCloseTimerRef.current) {
          clearTimeout(speakerCloseTimerRef.current)
          speakerCloseTimerRef.current = null
        }
        if (computerCloseTimerRef.current) {
          clearTimeout(computerCloseTimerRef.current)
          computerCloseTimerRef.current = null
        }
        if (photoFrameCloseTimerRef.current) {
          clearTimeout(photoFrameCloseTimerRef.current)
          photoFrameCloseTimerRef.current = null
        }
        if (arcadeCloseTimerRef.current) {
          clearTimeout(arcadeCloseTimerRef.current)
          arcadeCloseTimerRef.current = null
        }

        focusReturnRef.current = { ...posRef.current }

        setSpeakerFocused(false)
        setShowSpeakerOverlay(false)
        setSpeakerClosing(false)
        setComputerFocused(false)
        setShowComputerOverlay(false)
        setComputerClosing(false)
        setPhotoFrameFocused(false)
        setPhotoFrameClosing(false)
        setWindowFocused(false)
        setWindowClosing(false)
        setArcadeClosing(false)
        setArcadeFocused(true)
        return
      }
      if (zone.id === CAT_ZONE_ID) {
        pet()
        return
      }
      if (zone.type === "modal") {
        onZoneModal(zone.modal)
      } else if (zone.type === "useless") {
        onZoneUseless(zone.uselessId)
      }
    },
    [onZoneModal, onZoneUseless, pet]
  )

  const closeSpeakerFocus = useCallback(() => {
    if (speakerCloseTimerRef.current) {
      clearTimeout(speakerCloseTimerRef.current)
      speakerCloseTimerRef.current = null
    }

    if (reducedMotion) {
      posRef.current = { ...focusReturnRef.current }
      setShowSpeakerOverlay(false)
      setSpeakerClosing(false)
      setSpeakerFocused(false)
      return
    }

    setSpeakerClosing(true)
    setSpeakerFocused(false)
    speakerCloseTimerRef.current = setTimeout(() => {
      posRef.current = { ...focusReturnRef.current }
      setShowSpeakerOverlay(false)
      setSpeakerClosing(false)
      speakerCloseTimerRef.current = null
    }, FOCUS_TRANSITION_MS)
  }, [reducedMotion])

  const closeComputerFocus = useCallback(() => {
    if (computerCloseTimerRef.current) {
      clearTimeout(computerCloseTimerRef.current)
      computerCloseTimerRef.current = null
    }

    if (reducedMotion) {
      posRef.current = { ...focusReturnRef.current }
      setShowComputerOverlay(false)
      setComputerClosing(false)
      setComputerFocused(false)
      return
    }

    setComputerClosing(true)
    setComputerFocused(false)
    computerCloseTimerRef.current = setTimeout(() => {
      posRef.current = { ...focusReturnRef.current }
      setShowComputerOverlay(false)
      setComputerClosing(false)
      computerCloseTimerRef.current = null
    }, FOCUS_TRANSITION_MS)
  }, [reducedMotion])

  const closePhotoFrameFocus = useCallback(() => {
    if (photoFrameCloseTimerRef.current) {
      clearTimeout(photoFrameCloseTimerRef.current)
      photoFrameCloseTimerRef.current = null
    }

    if (reducedMotion) {
      posRef.current = { ...focusReturnRef.current }
      setPhotoFrameClosing(false)
      setPhotoFrameFocused(false)
      return
    }

    setPhotoFrameClosing(true)
    setPhotoFrameFocused(false)
    photoFrameCloseTimerRef.current = setTimeout(() => {
      posRef.current = { ...focusReturnRef.current }
      setPhotoFrameClosing(false)
      photoFrameCloseTimerRef.current = null
    }, FOCUS_TRANSITION_MS)
  }, [reducedMotion])

  const closeWindowFocus = useCallback(() => {
    if (windowCloseTimerRef.current) {
      clearTimeout(windowCloseTimerRef.current)
      windowCloseTimerRef.current = null
    }

    if (reducedMotion) {
      posRef.current = { ...focusReturnRef.current }
      setWindowClosing(false)
      setWindowFocused(false)
      return
    }

    setWindowClosing(true)
    setWindowFocused(false)
    windowCloseTimerRef.current = setTimeout(() => {
      posRef.current = { ...focusReturnRef.current }
      setWindowClosing(false)
      windowCloseTimerRef.current = null
    }, FOCUS_TRANSITION_MS)
  }, [reducedMotion])

  const closeArcadeFocus = useCallback(() => {
    if (arcadeCloseTimerRef.current) {
      clearTimeout(arcadeCloseTimerRef.current)
      arcadeCloseTimerRef.current = null
    }

    if (reducedMotion) {
      posRef.current = { ...focusReturnRef.current }
      setShowArcadeOverlay(false)
      setArcadeClosing(false)
      setArcadeFocused(false)
      return
    }

    setArcadeClosing(true)
    setArcadeFocused(false)
    arcadeCloseTimerRef.current = setTimeout(() => {
      posRef.current = { ...focusReturnRef.current }
      setShowArcadeOverlay(false)
      setArcadeClosing(false)
      arcadeCloseTimerRef.current = null
    }, FOCUS_TRANSITION_MS)
  }, [reducedMotion])

  useEffect(() => {
    return () => {
      if (speakerCloseTimerRef.current) {
        clearTimeout(speakerCloseTimerRef.current)
      }
      if (computerCloseTimerRef.current) {
        clearTimeout(computerCloseTimerRef.current)
      }
      if (photoFrameCloseTimerRef.current) {
        clearTimeout(photoFrameCloseTimerRef.current)
      }
      if (windowCloseTimerRef.current) {
        clearTimeout(windowCloseTimerRef.current)
      }
      if (arcadeCloseTimerRef.current) {
        clearTimeout(arcadeCloseTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!speakerFocused) return

    setSpeakerClosing(false)

    const timeout = setTimeout(() => {
      setShowSpeakerOverlay(true)
    }, reducedMotion ? 0 : FOCUS_TRANSITION_MS - 90)

    return () => clearTimeout(timeout)
  }, [speakerFocused, reducedMotion])

  useEffect(() => {
    if (!computerFocused) return

    const timeout = setTimeout(() => {
      setShowComputerOverlay(true)
    }, reducedMotion ? 0 : FOCUS_TRANSITION_MS - 60)

    return () => clearTimeout(timeout)
  }, [computerFocused, reducedMotion])

  useEffect(() => {
    if (!arcadeFocused) return

    const timeout = setTimeout(() => {
      setShowArcadeOverlay(true)
    }, reducedMotion ? 0 : FOCUS_TRANSITION_MS - 60)

    return () => clearTimeout(timeout)
  }, [arcadeFocused, reducedMotion])

  useEffect(() => {
    function syncSpeakerPlaybackState() {
      const audio = persistentSpeakerPlayer.audio
      const nextPlaying = Boolean(
        audio &&
          !audio.paused &&
          !audio.ended &&
          persistentSpeakerPlayer.status === "playing"
      )

      setIsSpeakerPlaying((prev) => (prev === nextPlaying ? prev : nextPlaying))
    }

    syncSpeakerPlaybackState()
    const timer = window.setInterval(syncSpeakerPlaybackState, 250)

    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const wrapper = wrapperRef.current
    const stage = stageRef.current
    if (!wrapper || !stage) return

    const syncSize = () => {
      setScreenSize({ width: wrapper.clientWidth, height: wrapper.clientHeight })
      setViewportSize({ width: stage.clientWidth, height: stage.clientHeight })
    }

    syncSize()

    const observer = new ResizeObserver(syncSize)
    observer.observe(wrapper)
    observer.observe(stage)

    return () => observer.disconnect()
  }, [])

  // Keyboard movement listeners
  useEffect(() => {
    function handleKeyDown(e) {
      if (speakerFocused && e.key === "Escape") {
        closeSpeakerFocus()
        return
      }
      if (computerFocused && e.key === "Escape") {
        closeComputerFocus()
        return
      }
      if (windowFocused && e.key === "Escape") {
        closeWindowFocus()
        return
      }
      if (arcadeFocused && e.key === "Escape") {
        closeArcadeFocus()
        return
      }
      if (windowFocused && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const activeIndex = WINDOW_OPTIONS.indexOf(WINDOW_OPTIONS.includes(period) ? period : "day")
        const direction = e.key === "ArrowLeft" ? -1 : 1
        const nextIndex = (activeIndex + direction + WINDOW_OPTIONS.length) % WINDOW_OPTIONS.length
        onOverridePeriod?.(WINDOW_OPTIONS[nextIndex])
        return
      }
      keysRef.current[e.key] = true
    }
    function handleKeyUp(e) {
      keysRef.current[e.key] = false
    }
    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("keyup", handleKeyUp)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("keyup", handleKeyUp)
    }
  }, [arcadeFocused, closeArcadeFocus, closeComputerFocus, closeSpeakerFocus, closeWindowFocus, computerFocused, onOverridePeriod, period, speakerFocused, triggerZone, windowFocused])

  useEffect(() => {
    let cancelled = false
    let readyTimeout = null
    const loadStart = performance.now()
    const sources = [
      IMAGE_SOURCES.room,
      ...DECOR.map((item) => item.src),
      ...Object.values(WINDOW_VIEWS),
      PHOTO_FRAME_DISPLAY_SRC
    ]

    const holdMs = getLoaderHoldMs()
    let loadedCount = 0
    setLoaderHoldMs(holdMs)

    Promise.all(
      sources.map(async (src) => {
        const image = await loadImage(src)
        loadedCount += 1
        if (!cancelled) setLoadProgress(loadedCount / sources.length)
        return [src, image]
      })
    ).then((entries) => {
      if (cancelled) return
      for (const [src, image] of entries) {
        if (image) imagesRef.current[src] = image
      }

      // hold the loader for a minimum time so fast loads do not just flash
      const elapsed = performance.now() - loadStart
      const remaining = Math.max(holdMs - elapsed, 0)
      readyTimeout = setTimeout(() => {
        if (cancelled) return
        markLoaderSeen()
        setAssetsReady(true)
        if (!hasNotifiedReadyRef.current) {
          hasNotifiedReadyRef.current = true
          onReady?.()
        }
      }, remaining)
    })

    return () => {
      cancelled = true
      if (readyTimeout) clearTimeout(readyTimeout)
    }
  }, [])

  // unmount the loader only after its exit transition finishes
  useEffect(() => {
    if (!assetsReady) return
    const timeout = setTimeout(() => setLoaderVisible(false), LOADER_EXIT_MS)
    return () => clearTimeout(timeout)
  }, [assetsReady])

  // Main draw and update loop
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext("2d")
    let raf = null
    let lastTime = performance.now()

    function step(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now

      // Keyboard driven movement
      let dx = 0
      let dy = 0
      const k = keysRef.current
      if (k["ArrowUp"]) dy -= 1
      if (k["ArrowDown"]) dy += 1
      if (k["ArrowLeft"]) dx -= 1
      if (k["ArrowRight"]) dx += 1

      if (speakerFocused || speakerClosing || computerFocused || computerClosing || photoFrameFocused || photoFrameClosing || windowFocused || windowClosing || arcadeFocused || arcadeClosing) {
        dx = 0
        dy = 0
      }

      // tracks whether anything changed this frame so we only re-render when needed
      let needsRender = false

      if (dx !== 0 || dy !== 0) {
        hasInteractedRef.current = true
        const len = Math.hypot(dx, dy) || 1
        posRef.current.x += (dx / len) * CAMERA_PAN_SPEED * dt
        posRef.current.y += (dy / len) * CAMERA_PAN_SPEED * dt
        needsRender = true
      }

      // Soft clamp to keep camera center inside world even before zoom constraints are applied.
      posRef.current.x = clamp(posRef.current.x, 0, WORLD_WIDTH)
      posRef.current.y = clamp(posRef.current.y, 0, WORLD_HEIGHT)

      // ease pointer parallax toward its target, small step each frame
      const curP = pointerParallaxRef.current
      const targetP = pointerParallaxTargetRef.current
      const nextX = curP.x + (targetP.x - curP.x) * PARALLAX_LERP
      const nextY = curP.y + (targetP.y - curP.y) * PARALLAX_LERP
      if (Math.abs(nextX - curP.x) > 0.02 || Math.abs(nextY - curP.y) > 0.02) {
        pointerParallaxRef.current = { x: nextX, y: nextY }
        needsRender = true
      }

      if (needsRender) forceRender()

      draw(ctx, now)

      raf = requestAnimationFrame(step)
    }

    function draw(ctx, now) {
      ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)

      const roomImage = imagesRef.current[IMAGE_SOURCES.room]
      if (roomImage) {
        ctx.drawImage(roomImage, 0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      } else {
        ctx.fillStyle = "#2a2f52"
        ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)
      }

      const windowViewSrc = WINDOW_VIEWS[period] || WINDOW_VIEWS.day
      const windowViewImage = imagesRef.current[windowViewSrc]
      if (windowViewImage) {
        drawImageCover(
          ctx,
          windowViewImage,
          WINDOW_VIEWPORT.x,
          WINDOW_VIEWPORT.y,
          WINDOW_VIEWPORT.width,
          WINDOW_VIEWPORT.height
        )
      }

      const photoFrameImage = imagesRef.current[PHOTO_FRAME_DISPLAY_SRC]
      if (photoFrameImage) {
        drawImageCover(
          ctx,
          photoFrameImage,
          PHOTO_FRAME_VIEWPORT.x,
          PHOTO_FRAME_VIEWPORT.y,
          PHOTO_FRAME_VIEWPORT.width,
          PHOTO_FRAME_VIEWPORT.height
        )
      }

      for (const item of DECOR) {
        const image = imagesRef.current[item.src]
        if (!image) continue
        if (item.id === CAT_ZONE_ID) {
          drawCat(ctx, image, item, getCatPose(catRef.current, now, reducedMotion))
          continue
        }
        ctx.drawImage(image, item.x, item.y, item.width, item.height)
      }

      for (const zone of ZONES) {
        if (!PLACEHOLDER_ZONE_IDS.has(zone.id)) continue

        ctx.fillStyle = zone.color
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height)
      }

      // Time of day tint overlay
      ctx.fillStyle = TIME_TINTS[period] || TIME_TINTS.day
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT)

      if (period === "night") {
        // A few stars scattered near the top of the room
        ctx.fillStyle = "rgba(255,255,255,0.5)"
        const starSeed = [40, 120, 260, 380, 520, 640, 760, 830]
        starSeed.forEach((sx, i) => {
          ctx.fillRect(sx, 12 + (i % 3) * 8, 2, 2)
        })
      }
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [arcadeClosing, arcadeFocused, catRef, computerClosing, computerFocused, period, photoFrameClosing, photoFrameFocused, photoFrameZone, reducedMotion, speakerClosing, speakerFocused, windowClosing, windowFocused])

  const speakerCenter = getZoneCenter(speakerZone, null)
  const computerCenter = getZoneCenter(computerZone, null)
  const catZone = ZONES.find((zone) => zone.id === CAT_ZONE_ID)
  // a fresh object each render, the camera clamps its center in place
  const computerFocusCenter = getComputerFocusCenter(computerZone, computerCenter)
  const computerFocusZoom = getComputerFocusZoom(computerZone, screenSize)
  const photoFrameCenter = getZoneCenter(photoFrameZone, null)
  const windowCenter = getZoneCenter(windowZone, null)
  const arcadeCenter = getZoneCenter(arcadeZone, null)
  const isAnyFocusActive = hasFocusedComponent({
    speakerFocused,
    speakerClosing,
    computerFocused,
    computerClosing,
    photoFrameFocused,
    photoFrameClosing,
    windowFocused,
    windowClosing,
    arcadeFocused,
    arcadeClosing
  })
  const focusedCenter = windowFocused || windowClosing
    ? windowCenter
    : photoFrameFocused || photoFrameClosing
    ? photoFrameCenter
    : speakerFocused || speakerClosing
    ? speakerCenter
    : computerFocused || computerClosing
      ? computerFocusCenter
      : arcadeFocused || arcadeClosing
        ? arcadeCenter
        : null
  const activeFocusedZone = windowFocused || windowClosing
    ? windowZone
    : photoFrameFocused || photoFrameClosing
      ? photoFrameZone
      : speakerFocused || speakerClosing
        ? speakerZone
        : computerFocused || computerClosing
          ? computerZone
          : arcadeFocused || arcadeClosing
            ? arcadeZone
            : null
  const shouldShowRotatePrompt =
    screenSize.width <= MOBILE_ROTATE_MAX_WIDTH && screenSize.height > screenSize.width
  const isSpeakerTransitioning = speakerFocused || speakerClosing
  const isComputerTransitioning = computerFocused || computerClosing
  const isPhotoFrameTransitioning = photoFrameFocused || photoFrameClosing
  const isWindowTransitioning = windowFocused || windowClosing
  const isArcadeTransitioning = arcadeFocused || arcadeClosing
  const isClosingFocus = speakerClosing || computerClosing || photoFrameClosing || windowClosing || arcadeClosing
  const responsiveZoom = shouldShowRotatePrompt ? 1 : getDeviceZoom(screenSize.width, screenSize.height)
  const useResponsiveCamera =
    !isSpeakerTransitioning && !isComputerTransitioning && !isPhotoFrameTransitioning && !isWindowTransitioning && !isArcadeTransitioning && responsiveZoom > 1
  const baseResponsiveCenter = useResponsiveCamera
    ? hasInteractedRef.current
      ? posRef.current
      : deskCenter || computerCenter
    : null
  // pointer parallax only applies while idle over the zoomed room, not mid drag or focus
  const parallaxActive = useResponsiveCamera && !dragRef.current.active && !isAnyFocusActive
  const parallax = parallaxActive ? pointerParallaxRef.current : { x: 0, y: 0 }
  const responsiveCenter = baseResponsiveCenter
    ? { x: baseResponsiveCenter.x + parallax.x, y: baseResponsiveCenter.y + parallax.y }
    : null
  const activeCenter = isClosingFocus ? focusReturnRef.current : (focusedCenter || responsiveCenter)

  const zoom = speakerClosing || computerClosing || photoFrameClosing || windowClosing || arcadeClosing
    ? responsiveZoom
    : speakerFocused
      ? SPEAKER_FOCUS_SCALE
      : computerFocused
        ? computerFocusZoom
        : windowFocused
          ? WINDOW_FOCUS_SCALE
        : arcadeFocused
          ? ARCADE_FOCUS_SCALE
          : photoFrameFocused
            ? PHOTO_FRAME_FOCUS_SCALE
            : responsiveZoom
  const focusTarget =
    isSpeakerTransitioning || isComputerTransitioning || isWindowTransitioning || isArcadeTransitioning
      ? FOCUS_TARGET_CENTER
      : FOCUS_TARGET_CENTER
  const { shiftX, shiftY } = computeCameraShift({
    viewportWidth: viewportSize.width,
    viewportHeight: viewportSize.height,
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    activeCenter,
    zoom,
    target: focusTarget
  })

  const visibleWorldWidth = viewportSize.width / zoom
  const visibleWorldHeight = viewportSize.height / zoom
  const minCenterX = visibleWorldWidth / 2
  const maxCenterX = WORLD_WIDTH - visibleWorldWidth / 2
  const minCenterY = visibleWorldHeight / 2
  const maxCenterY = WORLD_HEIGHT - visibleWorldHeight / 2

  // keep the persisted camera position valid within the pannable bounds
  if (hasInteractedRef.current) {
    posRef.current.x = clamp(posRef.current.x, minCenterX, maxCenterX)
    posRef.current.y = clamp(posRef.current.y, minCenterY, maxCenterY)
  }

  // clamp whatever center is actually used for this render, parallax included
  if (activeCenter) {
    activeCenter.x = clamp(activeCenter.x, minCenterX, maxCenterX)
    activeCenter.y = clamp(activeCenter.y, minCenterY, maxCenterY)
  }

  const animateCamera =
    !reducedMotion &&
    !(isSpeakerTransitioning && isCameraResizing) &&
    (
      speakerFocused ||
      speakerClosing ||
      isComputerTransitioning ||
      isPhotoFrameTransitioning ||
      isWindowTransitioning ||
      isArcadeTransitioning ||
      (useResponsiveCamera && !hasInteractedRef.current)
    )
  const cameraTransformStyle = {
    transform: `translate(${Math.round(shiftX)}px, ${Math.round(shiftY)}px) scale(${zoom})`,
    transition: animateCamera
      ? `transform ${FOCUS_TRANSITION_MS}ms ${FOCUS_EASING}`
      : "none"
  }

  const stageCoverScale = Math.max(
    screenSize.width / WORLD_WIDTH,
    screenSize.height / WORLD_HEIGHT
  )
  const stageWidth = Math.ceil(WORLD_WIDTH * stageCoverScale)
  const stageHeight = Math.ceil(WORLD_HEIGHT * stageCoverScale)

  const stageStyle = {
    width: `${stageWidth}px`,
    height: `${stageHeight}px`,
    transform: "translate(-50%, -50%)",
    pointerEvents: shouldShowRotatePrompt ? "none" : "auto"
  }

  const speakerOverlayStyle = resolveSpeakerOverlayStyle({
    screenSize,
    viewportSize,
    stageSize: { width: stageWidth, height: stageHeight },
    worldSize: { width: WORLD_WIDTH, height: WORLD_HEIGHT },
    camera: { shiftX: Math.round(shiftX), shiftY: Math.round(shiftY), zoom },
    zone: speakerZone
  })
  if (isCameraResizing) speakerOverlayStyle.transition = "none"

  const speakerMusicOrigin = useMemo(() => {
    if (!speakerZone) {
      return { x: 0, y: 0 }
    }

    return {
      x: speakerZone.x + speakerZone.width * 0.72,
      y: speakerZone.y + speakerZone.height * 0.2
    }
  }, [speakerZone])

  const computerOverlayStyle = useMemo(
    () => resolveOverlayAnchorStyle("computer", screenSize),
    [screenSize]
  )

  // Maps the monitor glass to its on-screen rectangle at the final focus camera
  const computerScreenLayout = useMemo(() => {
    if (!computerZone || !viewportSize.width || !viewportSize.height) return null

    const { shiftX: focusShiftX, shiftY: focusShiftY } = computeCameraShift({
      viewportWidth: viewportSize.width,
      viewportHeight: viewportSize.height,
      worldWidth: WORLD_WIDTH,
      worldHeight: WORLD_HEIGHT,
      activeCenter: getComputerFocusCenter(computerZone, null),
      zoom: computerFocusZoom,
      target: FOCUS_TARGET_CENTER
    })

    const stageLeft = (screenSize.width - stageWidth) / 2
    const stageTop = (screenSize.height - stageHeight) / 2
    const toScreenX = (worldX) =>
      stageLeft + Math.round(focusShiftX) + (worldX / WORLD_WIDTH) * viewportSize.width * computerFocusZoom
    const toScreenY = (worldY) =>
      stageTop + Math.round(focusShiftY) + (worldY / WORLD_HEIGHT) * viewportSize.height * computerFocusZoom

    const rect = getComputerScreenWorldRect(computerZone)
    const left = toScreenX(rect.x)
    const right = toScreenX(rect.x + rect.width)
    const top = toScreenY(rect.y)
    const bottom = toScreenY(rect.y + rect.height)
    const width = right - left
    const height = bottom - top
    const designHeight = Math.round((COMPUTER_DESIGN_WIDTH * height) / width)

    return {
      anchor: {
        left: `${left + width / 2}px`,
        top: `${top + height / 2}px`,
        width: `${width}px`,
        height: `${height}px`
      },
      scale: width / COMPUTER_DESIGN_WIDTH,
      designHeight
    }
  }, [computerZone, computerFocusZoom, screenSize, stageHeight, stageWidth, viewportSize])

  const arcadeOverlayStyle = useMemo(
    () => resolveOverlayAnchorStyle("arcade", screenSize),
    [screenSize]
  )

  const backToRoomButtonStyle = useMemo(
    () => resolveBackToRoomButtonStyle({
      screenSize,
      viewportSize,
      stageSize: { width: stageWidth, height: stageHeight },
      worldSize: { width: WORLD_WIDTH, height: WORLD_HEIGHT },
      camera: { shiftX, shiftY, zoom },
      zone: activeFocusedZone
    }),
    [activeFocusedZone, screenSize, shiftX, shiftY, stageHeight, stageWidth, viewportSize, zoom]
  )

  const windowControlsStyle = useMemo(
    () => resolveWindowControlsStyle(screenSize),
    [screenSize]
  )

  function handleBackToRoom() {
    if (windowFocused || windowClosing) {
      closeWindowFocus()
      return
    }
    if (photoFrameFocused || photoFrameClosing) {
      closePhotoFrameFocus()
      return
    }
    if (computerFocused || computerClosing) {
      closeComputerFocus()
      return
    }
    if (arcadeFocused || arcadeClosing) {
      closeArcadeFocus()
      return
    }
    if (speakerFocused || speakerClosing) {
      closeSpeakerFocus()
    }
  }

  function shiftWindowView(step) {
    const activeIndex = WINDOW_OPTIONS.indexOf(WINDOW_OPTIONS.includes(period) ? period : "day")
    const nextIndex = (activeIndex + step + WINDOW_OPTIONS.length) % WINDOW_OPTIONS.length
    onOverridePeriod?.(WINDOW_OPTIONS[nextIndex])
  }

  function panByScreenDelta(deltaX, deltaY) {
    if (zoom <= 1 || speakerFocused || speakerClosing || isComputerTransitioning || isPhotoFrameTransitioning || isWindowTransitioning || isArcadeTransitioning) return

    const worldPerScreenPixelX = WORLD_WIDTH / (viewportSize.width * zoom)
    const worldPerScreenPixelY = WORLD_HEIGHT / (viewportSize.height * zoom)
    posRef.current.x -= deltaX * worldPerScreenPixelX
    posRef.current.y -= deltaY * worldPerScreenPixelY
    hasInteractedRef.current = true
    forceRender()
  }

  // subtle camera nudge that follows the mouse, mouse only, not touch
  function updatePointerParallax(e) {
    if (e.pointerType !== "mouse") return
    if (shouldShowRotatePrompt || isAnyFocusActive || zoom <= 1) {
      pointerParallaxTargetRef.current = { x: 0, y: 0 }
      return
    }

    const wrapper = wrapperRef.current
    if (!wrapper) return
    const rect = wrapper.getBoundingClientRect()
    const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    const ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1)

    pointerParallaxTargetRef.current = {
      x: nx * POINTER_PARALLAX_STRENGTH,
      y: ny * POINTER_PARALLAX_STRENGTH
    }
  }

  function handlePointerDown(e) {
    if (shouldShowRotatePrompt) return
    const drag = dragRef.current
    drag.active = true
    drag.moved = false
    drag.pointerId = e.pointerId
    drag.lastX = e.clientX
    drag.lastY = e.clientY
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function handlePointerMove(e) {
    const drag = dragRef.current

    if (drag.active) {
      if (drag.pointerId !== e.pointerId) return

      const deltaX = e.clientX - drag.lastX
      const deltaY = e.clientY - drag.lastY
      drag.lastX = e.clientX
      drag.lastY = e.clientY

      if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
        drag.moved = true
      }

      panByScreenDelta(deltaX, deltaY)
      return
    }

    updatePointerParallax(e)
  }

  function handlePointerEnd(e) {
    const drag = dragRef.current
    if (drag.pointerId === e.pointerId) {
      drag.active = false
      drag.pointerId = null
    }
  }

  function handlePointerLeaveCanvas() {
    if (dragRef.current.active) return
    pointerParallaxTargetRef.current = { x: 0, y: 0 }
  }

  function handleCanvasClick(e) {
    if (dragRef.current.moved) {
      dragRef.current.moved = false
      return
    }

    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = WORLD_WIDTH / rect.width
    const scaleY = WORLD_HEIGHT / rect.height
    const x = (e.clientX - rect.left) * scaleX
    const y = (e.clientY - rect.top) * scaleY

    if (speakerFocused || speakerClosing || isComputerTransitioning || isPhotoFrameTransitioning || isWindowTransitioning || isArcadeTransitioning) {
      return
    }

    // If multiple zones overlap, prefer the last one because it is treated as topmost.
    const zone = [...ZONES].reverse().find((z) => pointInZone(x, y, z))
    if (zone) {
      hasInteractedRef.current = true
      triggerZone(zone)
    }
  }

return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <div className={styles.stage} ref={stageRef} style={stageStyle} aria-hidden={shouldShowRotatePrompt}>
        <canvas
          ref={canvasRef}
          width={WORLD_WIDTH}
          height={WORLD_HEIGHT}
          className={styles.canvas}
          style={cameraTransformStyle}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onPointerLeave={handlePointerLeaveCanvas}
          onClick={handleCanvasClick}
          role="img"
          aria-label="An explorable room with furniture and hidden interactions"
        />
        {!isAnyFocusActive ? (
          <div className={styles.musicNotesLayer} style={cameraTransformStyle}>
            <div
              className={styles.musicNotesWorld}
              style={{
                width: WORLD_WIDTH,
                height: WORLD_HEIGHT,
                transform: `scale(${stageWidth / WORLD_WIDTH}, ${stageHeight / WORLD_HEIGHT})`
              }}
            >
              <CatReaction
                reaction={catReaction}
                x={catZone.x + catZone.width / 2}
                y={catZone.y}
                reducedMotion={reducedMotion}
              />
            </div>
          </div>
        ) : null}
        {isSpeakerPlaying && !reducedMotion ? (
          <div className={styles.musicNotesLayer} style={cameraTransformStyle} aria-hidden="true">
            <div
              className={styles.musicNotesWorld}
              style={{
                width: WORLD_WIDTH,
                height: WORLD_HEIGHT,
                transform: `scale(${stageWidth / WORLD_WIDTH}, ${stageHeight / WORLD_HEIGHT})`
              }}
            >
              {["♪", "♫", "♬", "♪"].map((note, index) => (
                <span
                  key={index}
                  className={styles.musicNote}
                  style={{
                    "--note-x": `${speakerMusicOrigin.x + index * 11}`,
                    "--note-y": `${speakerMusicOrigin.y + (index % 2 === 0 ? 0 : 6)}`,
                    "--drift-x": `${index % 2 === 0 ? 16 : -12}px`,
                    "--delay": `${index * 0.95}s`,
                    "--duration": `${4.6 + index * 0.35}s`
                  }}
                >
                  {note}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      {shouldShowRotatePrompt ? (
        <div className={styles.rotatePrompt} role="status" aria-live="polite">
          <h2 className={styles.rotateTitle}>Rotate your phone</h2>
          <p className={styles.rotateText}>This room is designed for landscape view so every asset keeps its proportions.</p>
        </div>
      ) : null}
      {showSpeakerOverlay || speakerClosing ? (
        <div
          style={speakerOverlayStyle}
          className={
            speakerClosing
              ? styles.speakerOverlayAnchor + " " + styles.speakerOverlayClosing
              : styles.speakerOverlayAnchor + " " + styles.speakerOverlayOpen
          }
        >
          <SpeakerOverlay onClose={closeSpeakerFocus} />
        </div>
      ) : null}
      {showComputerOverlay || computerClosing ? (
        <div
          style={computerScreenLayout ? computerScreenLayout.anchor : computerOverlayStyle}
          className={
            (computerClosing
              ? styles.computerOverlayAnchor + " " + styles.computerOverlayClosing
              : styles.computerOverlayAnchor + " " + styles.computerOverlayOpen) +
            (computerScreenLayout ? " " + styles.computerScreenFit : "")
          }
        >
          {computerScreenLayout ? (
            <div
              className={styles.computerScreenScaler}
              style={{
                width: `${COMPUTER_DESIGN_WIDTH}px`,
                height: `${computerScreenLayout.designHeight}px`,
                transform: `scale(${computerScreenLayout.scale})`
              }}
            >
              <ComputerOverlay fit onClose={closeComputerFocus} reducedMotion={reducedMotion} />
            </div>
          ) : (
            <ComputerOverlay onClose={closeComputerFocus} reducedMotion={reducedMotion} />
          )}
        </div>
      ) : null}
      {showArcadeOverlay || arcadeClosing ? (
        <div
          style={arcadeOverlayStyle}
          className={
            arcadeClosing
              ? styles.arcadeOverlayAnchor + " " + styles.arcadeOverlayClosing
              : styles.arcadeOverlayAnchor + " " + styles.arcadeOverlayOpen
          }
        >
          <ArcadeModal onClose={closeArcadeFocus} />
        </div>
      ) : null}
      {isWindowTransitioning && !windowClosing && !shouldShowRotatePrompt ? (
        <div className={styles.windowControls} style={windowControlsStyle} role="group" aria-label="window view picker">
          <button
            type="button"
            className={styles.windowArrowButton}
            aria-label="Show previous window view"
            onClick={() => shiftWindowView(-1)}
          >
            <span aria-hidden="true">&lt;</span>
          </button>
          <button
            type="button"
            className={styles.windowArrowButton}
            aria-label="Show next window view"
            onClick={() => shiftWindowView(1)}
          >
            <span aria-hidden="true">&gt;</span>
          </button>
        </div>
      ) : null}
      {isAnyFocusActive && !shouldShowRotatePrompt ? (
        <button
          type="button"
          className={
            isClosingFocus
              ? styles.focusBackButton + " " + styles.focusBackButtonClosing
              : styles.focusBackButton + " " + styles.focusBackButtonOpen
          }
          style={backToRoomButtonStyle}
          onClick={handleBackToRoom}
        >
          {BACK_TO_ROOM_LABEL}
        </button>
      ) : null}
      {loaderVisible ? (
        <RoomLoader
          progress={loadProgress}
          holdMs={loaderHoldMs}
          isLeaving={assetsReady}
          reducedMotion={reducedMotion}
        />
      ) : null}
    </div>
  )
}