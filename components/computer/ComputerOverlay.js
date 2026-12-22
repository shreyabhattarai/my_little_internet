"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import styles from "./ComputerOverlay.module.css"
import { desktopApps, notesContent, internetLinks } from "@/lib/computer"
import { photos } from "@/lib/photos"
import { trashContents } from "@/lib/useless"
import {
  IconWindowsFlag,
  IconFolder,
  IconPicturesFolder,
  IconNotepad,
  IconInternet,
  IconRecycleBin,
  IconChevron,
  IconPlay,
  IconPause
} from "./icons"

const folderOrder = ["photos", "notes", "internet", "trash"]

const folderPositions = {
  photos: { row: 0, col: 0 },
  notes: { row: 1, col: 0 },
  internet: { row: 0, col: 1 },
  trash: { row: 1, col: 1 }
}

const EXPLORER_CLOSE_MS = 190
const SLIDESHOW_INTERVAL_MS = 2600
const SHUTDOWN_MS = 1500
const RESTART_MS = 1700
const STANDBY_FLASH_MS = 260
const BOOT_LOGO_MS = 1900
const BOOT_WELCOME_MS = 1200
const STARTUP_SOUND_SRC = "/sounds/Windows%20XP%20Startup%20Sound.mp3"
const BALLOON_DELAY_MS = 900
const BALLOON_VISIBLE_MS = 5200

const wallpapers = [
  { id: "bliss", label: "Bliss" },
  { id: "sunset", label: "Sunset" },
  { id: "night", label: "Night Sky" }
]

const NOTES_KEY = "mli-notes"
const FAVS_KEY = "mli-photo-favs"

function countWords(text) {
  const trimmed = text.trim()
  return trimmed ? trimmed.split(/\s+/).length : 0
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"]

function buildCalendar(date) {
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < firstDay; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  return cells
}

function formatClock(date) {
  let hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, "0")
  const suffix = hours >= 12 ? "PM" : "AM"
  hours = hours % 12
  if (hours === 0) hours = 12
  return `${hours}:${minutes} ${suffix}`
}

function formatTrayDate(date) {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric"
  })
}

function FolderIconFor({ id, isTrashEmpty }) {
  if (id === "photos") return <IconPicturesFolder />
  if (id === "trash") return <IconRecycleBin isFull={!isTrashEmpty} />
  if (id === "internet") return <IconInternet size={26} />
  if (id === "notes") return <IconNotepad size={26} />
  return <IconFolder />
}

export default function ComputerOverlay({ onClose, reducedMotion, fit = false }) {
  const [bootPhase, setBootPhase] = useState("logo")
  const [isBooted, setIsBooted] = useState(false)
  const [bootCycle, setBootCycle] = useState(0)
  const [activeFolder, setActiveFolder] = useState("")
  const [explorerClosing, setExplorerClosing] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [isFrameMaximized, setIsFrameMaximized] = useState(false)
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(null)
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(false)
  const [trashItems, setTrashItems] = useState(trashContents)
  const [isStartMenuOpen, setIsStartMenuOpen] = useState(false)
  const [shutdownStage, setShutdownStage] = useState(null)
  const [isStandbyFlashing, setIsStandbyFlashing] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [wallpaperIndex, setWallpaperIndex] = useState(0)
  const [contextMenu, setContextMenu] = useState(null)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [balloon, setBalloon] = useState(null)
  const [windowOffset, setWindowOffset] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const [selectedIcon, setSelectedIcon] = useState(null)
  const [isExplorerMaximized, setIsExplorerMaximized] = useState(false)
  const [isDisplayOpen, setIsDisplayOpen] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [removingTrashId, setRemovingTrashId] = useState(null)
  const [notes, setNotes] = useState(() => notesContent.map((note) => ({ ...note, modified: null })))
  const [openNoteId, setOpenNoteId] = useState(null)
  const [pendingDeleteId, setPendingDeleteId] = useState(null)
  const [favorites, setFavorites] = useState([])
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false)
  const [isZoomed, setIsZoomed] = useState(false)
  const [zoomOrigin, setZoomOrigin] = useState("50% 50%")
  const [storageReady, setStorageReady] = useState(false)

  const explorerTimeoutRef = useRef(null)
  const powerTimeoutRef = useRef(null)
  const standbyTimeoutRef = useRef(null)
  const startMenuRef = useRef(null)
  const startButtonRef = useRef(null)
  const desktopRef = useRef(null)
  const mutedRef = useRef(false)
  const startupAudioRef = useRef(null)
  const dragRef = useRef(null)
  const calendarRef = useRef(null)
  const clockRef = useRef(null)
  const balloonTimeoutRef = useRef(null)

  const desktopFolders = useMemo(() => {
    return folderOrder.map((id) => desktopApps.find((app) => app.id === id)).filter(Boolean)
  }, [])

  mutedRef.current = isMuted

  const currentFolder = desktopApps.find((app) => app.id === activeFolder)
  const currentPhoto = selectedPhotoIndex !== null ? photos[selectedPhotoIndex] : null

  // boot sequence: logo with sliding blocks, then the welcome screen, then the desktop
  useEffect(() => {
    function playStartupSound() {
      if (mutedRef.current) return
      try {
        startupAudioRef.current?.pause()
        const audio = new Audio(STARTUP_SOUND_SRC)
        audio.volume = 0.6
        startupAudioRef.current = audio
        audio.play().catch(() => {})
      } catch {}
    }

    if (reducedMotion) {
      setBootPhase("ready")
      setIsBooted(true)
      playStartupSound()
      return
    }

    setBootPhase("logo")
    let welcomeId = null
    const logoId = window.setTimeout(() => {
      setBootPhase("welcome")
      playStartupSound()
      welcomeId = window.setTimeout(() => {
        setBootPhase("ready")
        setIsBooted(true)
      }, BOOT_WELCOME_MS)
    }, BOOT_LOGO_MS)

    return () => {
      window.clearTimeout(logoId)
      window.clearTimeout(welcomeId)
    }
  }, [reducedMotion, bootCycle])

  useEffect(() => {
    return () => startupAudioRef.current?.pause()
  }, [])

  // real clock, ticks every second
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  // notes and favorites survive closing the computer
  useEffect(() => {
    try {
      const rawNotes = window.localStorage.getItem(NOTES_KEY)
      if (rawNotes) {
        const parsed = JSON.parse(rawNotes)
        if (Array.isArray(parsed)) setNotes(parsed)
      }
      const rawFavs = window.localStorage.getItem(FAVS_KEY)
      if (rawFavs) {
        const parsed = JSON.parse(rawFavs)
        if (Array.isArray(parsed)) setFavorites(parsed)
      }
    } catch {}
    setStorageReady(true)
  }, [])

  useEffect(() => {
    if (!storageReady) return
    try {
      window.localStorage.setItem(NOTES_KEY, JSON.stringify(notes))
      window.localStorage.setItem(FAVS_KEY, JSON.stringify(favorites))
    } catch {}
  }, [notes, favorites, storageReady])

  useEffect(() => {
    setIsZoomed(false)
  }, [selectedPhotoIndex])

  // left/right arrows browse photos while one is open
  useEffect(() => {
    if (activeFolder !== "photos" || isMinimized || selectedPhotoIndex === null) return

    function handlePhotoKey(event) {
      if (shutdownStage || isDisplayOpen) return
      const total = photos.length
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        setSelectedPhotoIndex((prev) => (prev - 1 + total) % total)
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        setSelectedPhotoIndex((prev) => (prev + 1) % total)
      }
    }

    window.addEventListener("keydown", handlePhotoKey)
    return () => window.removeEventListener("keydown", handlePhotoKey)
  }, [activeFolder, isMinimized, selectedPhotoIndex, shutdownStage, isDisplayOpen])

  // welcome balloon shortly after each boot
  useEffect(() => {
    if (!isBooted) return
    const showId = window.setTimeout(
      () => setBalloon({ title: "Welcome back", body: "Right-click the desktop to change the wallpaper." }),
      reducedMotion ? 0 : BALLOON_DELAY_MS
    )
    balloonTimeoutRef.current = window.setTimeout(
      () => setBalloon(null),
      (reducedMotion ? 0 : BALLOON_DELAY_MS) + BALLOON_VISIBLE_MS
    )
    return () => {
      window.clearTimeout(showId)
      window.clearTimeout(balloonTimeoutRef.current)
    }
  }, [isBooted, reducedMotion])

  useEffect(() => {
    if (!isCalendarOpen && !contextMenu) return

    function handlePointerDown(event) {
      if (calendarRef.current?.contains(event.target)) return
      if (clockRef.current?.contains(event.target)) return
      if (event.target.closest?.("[data-context-menu]")) return
      setIsCalendarOpen(false)
      setContextMenu(null)
    }

    window.addEventListener("pointerdown", handlePointerDown)
    return () => window.removeEventListener("pointerdown", handlePointerDown)
  }, [isCalendarOpen, contextMenu])

  useEffect(() => {
    return () => {
      if (explorerTimeoutRef.current) window.clearTimeout(explorerTimeoutRef.current)
      if (powerTimeoutRef.current) window.clearTimeout(powerTimeoutRef.current)
      if (standbyTimeoutRef.current) window.clearTimeout(standbyTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (!isStartMenuOpen) return

    function handlePointerDown(event) {
      if (startMenuRef.current?.contains(event.target)) return
      if (startButtonRef.current?.contains(event.target)) return
      setIsStartMenuOpen(false)
    }

    window.addEventListener("pointerdown", handlePointerDown)
    return () => window.removeEventListener("pointerdown", handlePointerDown)
  }, [isStartMenuOpen])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key !== "Escape") return

      if (isDisplayOpen) {
        setIsDisplayOpen(false)
        return
      }
      if (contextMenu || isCalendarOpen) {
        setContextMenu(null)
        setIsCalendarOpen(false)
        return
      }
      if (shutdownStage === "confirm") {
        setShutdownStage(null)
        return
      }
      if (isStartMenuOpen) {
        setIsStartMenuOpen(false)
        return
      }
      if (activeFolder && !isMinimized) {
        closeFolder()
        return
      }
      onClose()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFolder, isMinimized, isStartMenuOpen, shutdownStage, contextMenu, isCalendarOpen, isDisplayOpen, onClose, reducedMotion])

  // slideshow autoplay, only while photos folder is open and visible
  useEffect(() => {
    if (!isSlideshowPlaying || activeFolder !== "photos" || isMinimized || reducedMotion) return
    if (photos.length < 2) return

    const id = window.setInterval(() => {
      setSelectedPhotoIndex((prev) => {
        const base = prev === null ? 0 : prev
        return (base + 1) % photos.length
      })
    }, SLIDESHOW_INTERVAL_MS)

    return () => window.clearInterval(id)
  }, [isSlideshowPlaying, activeFolder, isMinimized, reducedMotion])

  // desktop keyboard shortcuts: arrows move the selection, Enter opens, F5 refreshes
  useEffect(() => {
    function handleDesktopKey(event) {
      if (!isBooted || shutdownStage || isDisplayOpen) return
      if (event.target.closest?.("input, textarea")) return

      if (event.key === "F5") {
        event.preventDefault()
        setRefreshTick((prev) => prev + 1)
        return
      }

      if (activeFolder && !isMinimized) return

      const index = folderOrder.indexOf(selectedIcon)
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault()
        setSelectedIcon(folderOrder[(index + 1) % folderOrder.length])
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault()
        setSelectedIcon(folderOrder[(index <= 0 ? folderOrder.length : index) - 1])
      } else if (event.key === "Enter" && selectedIcon) {
        event.preventDefault()
        openFolder(selectedIcon)
      }
    }

    window.addEventListener("keydown", handleDesktopKey)
    return () => window.removeEventListener("keydown", handleDesktopKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBooted, shutdownStage, isDisplayOpen, activeFolder, isMinimized, selectedIcon])

  function openFolder(id) {
    if (explorerTimeoutRef.current) {
      window.clearTimeout(explorerTimeoutRef.current)
      explorerTimeoutRef.current = null
    }
    setExplorerClosing(false)
    setActiveFolder(id)
    setIsMinimized(false)
    setIsStartMenuOpen(false)
    setSelectedPhotoIndex(null)
    setIsSlideshowPlaying(false)
    setContextMenu(null)
    setIsCalendarOpen(false)
    setWindowOffset({ x: 0, y: 0 })
    setIsExplorerMaximized(false)
    setSelectedIcon(id)
    setOpenNoteId(null)
    setPendingDeleteId(null)
    setShowFavoritesOnly(false)
  }

  function createNote() {
    const id = `note-${Date.now()}`
    setNotes((prev) => [{ id, title: "Untitled", body: "", modified: Date.now() }, ...prev])
    setOpenNoteId(id)
  }

  function updateNote(id, patch) {
    setNotes((prev) =>
      prev.map((note) => (note.id === id ? { ...note, ...patch, modified: Date.now() } : note))
    )
  }

  function deleteNote(id) {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id)
      return
    }
    setNotes((prev) => prev.filter((note) => note.id !== id))
    setOpenNoteId(null)
    setPendingDeleteId(null)
  }

  function toggleFavorite(id) {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  function handleZoomMove(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * 100
    const y = ((event.clientY - rect.top) / rect.height) * 100
    setZoomOrigin(`${x}% ${y}%`)
  }

  function handleIconClick(id) {
    setSelectedIcon(id)
    setContextMenu(null)
    setIsCalendarOpen(false)
    setIsStartMenuOpen(false)
    // touch screens have no double-click, so a tap opens directly
    if (window.matchMedia?.("(pointer: coarse)").matches) openFolder(id)
  }

  function handleDesktopClick(event) {
    if (!event.target.closest("button, section, ul, [role=dialog]")) setSelectedIcon(null)
  }

  function openDisplayProperties() {
    setIsStartMenuOpen(false)
    setContextMenu(null)
    setIsDisplayOpen(true)
  }

  function handleDesktopContextMenu(event) {
    if (!isBooted || shutdownStage) return
    event.preventDefault()
    const rect = desktopRef.current.getBoundingClientRect()
    const scale = rect.width / desktopRef.current.offsetWidth || 1
    const x = Math.min((event.clientX - rect.left) / scale, desktopRef.current.offsetWidth - 190)
    const y = Math.min((event.clientY - rect.top) / scale, desktopRef.current.offsetHeight - 170)
    setIsStartMenuOpen(false)
    setIsCalendarOpen(false)
    setContextMenu({ x: Math.max(4, x), y: Math.max(4, y) })
  }

  function cycleWallpaper() {
    setWallpaperIndex((prev) => (prev + 1) % wallpapers.length)
    setContextMenu(null)
  }

  function refreshDesktop() {
    setRefreshTick((prev) => prev + 1)
    setContextMenu(null)
  }

  function handleTitlePointerDown(event) {
    if (event.button !== 0 || isExplorerMaximized || event.target.closest("button")) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: windowOffset.x,
      originY: windowOffset.y
    }
    setIsDragging(true)
  }

  function handleTitlePointerMove(event) {
    const drag = dragRef.current
    if (!drag || !desktopRef.current) return
    const desktop = desktopRef.current
    const scale = desktop.getBoundingClientRect().width / desktop.offsetWidth || 1
    const x = drag.originX + (event.clientX - drag.startX) / scale
    const y = drag.originY + (event.clientY - drag.startY) / scale
    setWindowOffset({
      x: Math.max(-desktop.offsetWidth * 0.6, Math.min(desktop.offsetWidth * 0.6, x)),
      y: Math.max(-12, Math.min(desktop.offsetHeight - 70, y))
    })
  }

  function handleTitlePointerUp() {
    dragRef.current = null
    setIsDragging(false)
  }

  function closeFolder() {
    if (reducedMotion) {
      setActiveFolder("")
      setIsSlideshowPlaying(false)
      return
    }

    setExplorerClosing(true)
    explorerTimeoutRef.current = window.setTimeout(() => {
      setActiveFolder("")
      setExplorerClosing(false)
      setIsSlideshowPlaying(false)
    }, EXPLORER_CLOSE_MS)
  }

  function handleTaskbarClick() {
    setIsMinimized((prev) => !prev)
  }

  function deleteForever(id) {
    if (reducedMotion) {
      setTrashItems((prev) => prev.filter((item) => item.id !== id))
      return
    }
    setRemovingTrashId(id)
    window.setTimeout(() => {
      setTrashItems((prev) => prev.filter((item) => item.id !== id))
      setRemovingTrashId(null)
    }, 260)
  }

  function goToPhoto(index) {
    const total = photos.length
    setSelectedPhotoIndex(((index % total) + total) % total)
  }

  function toggleSlideshow() {
    setIsSlideshowPlaying((prev) => {
      const next = !prev
      if (next && selectedPhotoIndex === null) setSelectedPhotoIndex(0)
      return next
    })
  }

  function handleStandBy() {
    setIsStartMenuOpen(false)
    setShutdownStage(null)
    setIsStandbyFlashing(true)
    standbyTimeoutRef.current = window.setTimeout(
      () => setIsStandbyFlashing(false),
      reducedMotion ? 0 : STANDBY_FLASH_MS
    )
  }

  function handleTurnOff() {
    setShutdownStage("shutting-down")
    powerTimeoutRef.current = window.setTimeout(onClose, reducedMotion ? 0 : SHUTDOWN_MS)
  }

  function handleRestart() {
    setShutdownStage("restarting")
    powerTimeoutRef.current = window.setTimeout(() => {
      setActiveFolder("")
      setIsMinimized(false)
      setIsFrameMaximized(false)
      setSelectedPhotoIndex(null)
      setIsSlideshowPlaying(false)
      setWindowOffset({ x: 0, y: 0 })
      setIsExplorerMaximized(false)
      setOpenNoteId(null)
      setSelectedIcon(null)
      setBalloon(null)
      setIsBooted(false)
      setBootPhase("logo")
      setBootCycle((prev) => prev + 1)
      setShutdownStage(null)
    }, reducedMotion ? 0 : RESTART_MS)
  }

  function getItemCount() {
    if (activeFolder === "photos") return photos.length
    if (activeFolder === "notes") return notes.length
    if (activeFolder === "internet") return internetLinks.length
    return trashItems.length
  }

  function renderTaskPane() {
    const label = currentFolder?.label || "Folder"
    const count = getItemCount()

    return (
      <aside className={styles.taskPane}>
        <div className={styles.taskPaneIcon}>
          <FolderIconFor id={activeFolder} isTrashEmpty={trashItems.length === 0} />
        </div>
        <p className={styles.taskPaneTitle}>{label}</p>
        <p className={styles.taskPaneMeta}>
          {activeFolder === "photos" ? "Picture folder" : "File folder"}
        </p>
        <p className={styles.taskPaneMeta}>
          {count} {count === 1 ? "object" : "objects"}
        </p>

        {activeFolder === "photos" && photos.length > 1 ? (
          <button
            type="button"
            className={styles.taskPaneAction}
            onClick={toggleSlideshow}
            disabled={reducedMotion}
            title={reducedMotion ? "Slideshow disabled by your motion setting" : "Play through every photo"}
          >
            {isSlideshowPlaying ? <IconPause size={12} /> : <IconPlay size={12} />}
            {isSlideshowPlaying ? "Stop slideshow" : "View as slideshow"}
          </button>
        ) : null}

        {activeFolder === "photos" && photos.length > 0 ? (
          <button
            type="button"
            className={styles.taskPaneAction}
            onClick={() => {
              setShowFavoritesOnly((prev) => !prev)
              setSelectedPhotoIndex(null)
              setIsSlideshowPlaying(false)
            }}
            aria-pressed={showFavoritesOnly}
          >
            {showFavoritesOnly ? "♥ Show all photos" : `♡ Favorites only (${favorites.length})`}
          </button>
        ) : null}

        {activeFolder === "notes" ? (
          <button type="button" className={styles.taskPaneAction} onClick={createNote}>
            + New note
          </button>
        ) : null}

        {currentPhoto ? (
          <div className={styles.taskPaneDetails}>
            <p className={styles.taskPaneMeta}>
              <strong>Date</strong> {currentPhoto.date}
            </p>
            <p className={styles.taskPaneMeta}>
              <strong>Place</strong> {currentPhoto.location}
            </p>
          </div>
        ) : null}
      </aside>
    )
  }

  function renderExplorerContent() {
    if (activeFolder === "photos") {
      if (photos.length === 0) {
        return (
          <div className={styles.emptyFolder}>
            <span aria-hidden="true">🖼️</span>
            <p>no photos yet</p>
          </div>
        )
      }

      if (currentPhoto) {
        return (
          <div className={styles.filmstrip}>
            <div className={styles.filmstripStage}>
              <button
                type="button"
                className={styles.filmstripArrow}
                onClick={() => goToPhoto(selectedPhotoIndex - 1)}
                aria-label="Previous photo"
              >
                <IconChevron direction="left" />
              </button>

              <div
                className={`${styles.filmstripFrame} ${isZoomed ? styles.filmstripZoomed : ""}`}
                onClick={() => setIsZoomed((prev) => !prev)}
                onMouseMove={isZoomed ? handleZoomMove : undefined}
                title={isZoomed ? "Click to zoom out" : "Click to zoom in"}
              >
                <img
                  key={currentPhoto.id}
                  src={currentPhoto.src}
                  alt={currentPhoto.caption}
                  className={styles.filmstripImage}
                  style={isZoomed ? { transform: "scale(2.2)", transformOrigin: zoomOrigin, animation: "none" } : undefined}
                />
                <button
                  type="button"
                  className={`${styles.favoriteButton} ${favorites.includes(currentPhoto.id) ? styles.favoriteActive : ""}`}
                  onClick={(event) => {
                    event.stopPropagation()
                    toggleFavorite(currentPhoto.id)
                  }}
                  aria-pressed={favorites.includes(currentPhoto.id)}
                  aria-label="Toggle favorite"
                  title="Favorite"
                >
                  {favorites.includes(currentPhoto.id) ? "♥" : "♡"}
                </button>
                {isSlideshowPlaying ? (
                  <span
                    key={selectedPhotoIndex}
                    className={styles.slideProgress}
                    style={{ animationDuration: `${SLIDESHOW_INTERVAL_MS}ms` }}
                  />
                ) : null}
              </div>

              <button
                type="button"
                className={styles.filmstripArrow}
                onClick={() => goToPhoto(selectedPhotoIndex + 1)}
                aria-label="Next photo"
              >
                <IconChevron direction="right" />
              </button>
            </div>

            <p className={styles.filmstripCaption}>
              {currentPhoto.caption}
              <span className={styles.filmstripCounter}>
                {" "}
                ({selectedPhotoIndex + 1} of {photos.length})
              </span>
            </p>
            {currentPhoto.memory ? (
              <p className={styles.filmstripMemory}>{currentPhoto.memory}</p>
            ) : null}

            <div className={styles.filmstripTray}>
              {photos.map((photo, index) => (
                <button
                  key={photo.id}
                  className={`${styles.filmstripThumb} ${
                    index === selectedPhotoIndex ? styles.filmstripThumbActive : ""
                  }`}
                  onClick={() => goToPhoto(index)}
                  aria-label={`Show photo ${index + 1}`}
                  aria-current={index === selectedPhotoIndex}
                >
                  <img src={photo.src} alt="" />
                </button>
              ))}
            </div>

            <button className={styles.xpAction} onClick={() => setSelectedPhotoIndex(null)}>
              <IconChevron direction="left" size={12} /> Back to all photos
            </button>
          </div>
        )
      }

      const visible = photos
        .map((photo, index) => ({ photo, index }))
        .filter(({ photo }) => !showFavoritesOnly || favorites.includes(photo.id))

      if (visible.length === 0) {
        return (
          <div className={styles.emptyFolder}>
            <span aria-hidden="true">♡</span>
            <p>no favorites yet, open a photo and tap the heart</p>
          </div>
        )
      }

      return (
        <div className={styles.photoGrid}>
          {visible.map(({ photo, index }) => (
            <button key={photo.id} className={styles.photoThumb} onClick={() => goToPhoto(index)}>
              <span className={styles.photoThumbFrame}>
                <img src={photo.src} alt={photo.caption} />
                {favorites.includes(photo.id) ? <span className={styles.thumbHeart}>♥</span> : null}
              </span>
              <span className={styles.photoThumbLabel}>{photo.location}</span>
            </button>
          ))}
        </div>
      )
    }

    if (activeFolder === "notes") {
      const openNote = notes.find((note) => note.id === openNoteId)

      if (openNote) {
        return (
          <div className={styles.notepad}>
            <div className={styles.notepadMenu}>
              <button type="button" onClick={() => { setOpenNoteId(null); setPendingDeleteId(null) }}>
                <IconChevron direction="left" size={12} /> All notes
              </button>
              <button
                type="button"
                className={pendingDeleteId === openNote.id ? styles.notepadDanger : undefined}
                onClick={() => deleteNote(openNote.id)}
                onBlur={() => setPendingDeleteId(null)}
              >
                {pendingDeleteId === openNote.id ? "Click again to delete" : "Delete"}
              </button>
              <span className={styles.notepadSaved}>Saved</span>
            </div>
            <input
              className={styles.notepadTitle}
              value={openNote.title}
              maxLength={60}
              onChange={(event) => updateNote(openNote.id, { title: event.target.value })}
              aria-label="Note title"
            />
            <textarea
              className={styles.notepadArea}
              value={openNote.body}
              onChange={(event) => updateNote(openNote.id, { body: event.target.value })}
              placeholder="start typing..."
              spellCheck={false}
              autoFocus
              aria-label="Note text"
            />
            <div className={styles.notepadStatus}>
              <span>{countWords(openNote.body)} words, {openNote.body.length} characters</span>
              <span>
                {openNote.modified
                  ? `Edited ${new Date(openNote.modified).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`
                  : "Original"}
              </span>
            </div>
          </div>
        )
      }

      if (notes.length === 0) {
        return (
          <div className={styles.emptyFolder}>
            <span aria-hidden="true">📝</span>
            <p>no notes yet, make one with New note</p>
          </div>
        )
      }

      return (
        <ul className={styles.noteList}>
          {notes.map((note) => (
            <li key={note.id}>
              <button type="button" className={styles.noteRow} onClick={() => setOpenNoteId(note.id)}>
                <div className={styles.noteIcon}>
                  <IconNotepad size={20} />
                </div>
                <div>
                  <p className={styles.noteTitle}>{note.title || "Untitled"}.txt</p>
                  <p className={styles.noteBody}>{note.body}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )
    }

    if (activeFolder === "internet") {
      if (internetLinks.length === 0) {
        return (
          <div className={styles.emptyFolder}>
            <span aria-hidden="true">🔗</span>
            <p>no bookmarks yet</p>
          </div>
        )
      }

      return (
        <div>
          <p className={styles.metaLine}>Bookmarks from old internet rabbit holes:</p>
          <ul className={styles.linksList}>
            {internetLinks.map((link) => (
              <li key={link.id}>
                <div className={styles.linkIcon}>
                  <IconInternet size={18} />
                </div>
                <div>
                  <strong>{link.label}</strong>
                  <span>{link.note}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )
    }

    if (activeFolder === "trash") {
      return (
        <div>
          {trashItems.length === 0 ? (
            <div className={styles.emptyFolder}>
              <span aria-hidden="true">🗑️</span>
              <p>the trash is empty, oddly satisfying</p>
            </div>
          ) : (
            <ul className={styles.trashList}>
              {trashItems.map((item) => (
                <li key={item.id} className={removingTrashId === item.id ? styles.trashRemoving : undefined}>
                  <span>{item.name}</span>
                  <button className={styles.xpDanger} onClick={() => deleteForever(item.id)}>
                    Delete Forever
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )
    }

    return null
  }

  return (
    <section
      className={`${styles.frame} ${fit ? styles.frameFit : ""} ${isFrameMaximized ? styles.frameMaximized : ""}`}
      aria-label="Computer desktop overlay"
    >
      {!fit ? (
      <header className={styles.windowBar}>
        <div className={styles.windowTitleGroup}>
          <IconWindowsFlag />
          <span className={styles.windowTitle}>Windows XP</span>
        </div>
        <div className={styles.windowControls}>
          <button type="button" className={styles.decorativeControl} aria-label="Minimize" title="Minimize">
            _
          </button>
          <button
            type="button"
            aria-label={isFrameMaximized ? "Restore down" : "Maximize"}
            title={isFrameMaximized ? "Restore down" : "Maximize"}
            onClick={() => setIsFrameMaximized((prev) => !prev)}
          >
            {isFrameMaximized ? "❐" : "□"}
          </button>
          <button
            type="button"
            className={styles.closeControl}
            aria-label="Close computer"
            onClick={onClose}
            title="Close"
          >
            ✕
          </button>
        </div>
      </header>
      ) : null}

      <div className={styles.desktopShell}>
        <div
          ref={desktopRef}
          className={isBooted ? styles.desktopReady : styles.desktopBooting}
          onContextMenu={handleDesktopContextMenu}
          onClick={handleDesktopClick}
        >
          <div className={`${styles.wallpaper} ${styles[`wallpaper_${wallpapers[wallpaperIndex].id}`]}`}>
            <div className={styles.wallpaperSun} />
            <div className={styles.wallpaperHillFar} />
            <div className={styles.wallpaperHillNear} />
            <div className={styles.wallpaperStars} />
          </div>

          {!isBooted && bootPhase === "logo" ? (
            <div className={styles.bootScreen}>
              <div className={styles.bootLogo}>
                <IconWindowsFlag size={58} />
                <div className={styles.bootWordmark}>
                  <span className={styles.bootMicrosoft}>Microsoft<sup>®</sup></span>
                  <span className={styles.bootWindows}>
                    Windows<span className={styles.bootXp}>xp</span>
                  </span>
                </div>
              </div>
              <div className={styles.bootBarTrack} aria-label="Starting Windows">
                <div className={styles.bootBlocks}>
                  <i />
                  <i />
                  <i />
                </div>
              </div>
              <span className={styles.bootCopyright}>Copyright © Microsoft Corporation</span>
              <span className={styles.bootBrand}>Microsoft</span>
            </div>
          ) : null}

          {!isBooted && bootPhase === "welcome" ? (
            <div className={styles.welcomeScreen}>
              <div className={styles.welcomeTopBar} />
              <div className={styles.welcomeCenter}>
                <div className={styles.welcomeLeft}>
                  <IconWindowsFlag size={44} />
                  <span className={styles.welcomeBrand}>Windows<b>xp</b></span>
                </div>
                <div className={styles.welcomeRight}>
                  <p className={styles.welcomeText}>welcome</p>
                  <div className={styles.welcomeUser}>
                    <span className={styles.welcomeAvatar} aria-hidden="true">🙂</span>
                    <span>Guest</span>
                  </div>
                </div>
              </div>
              <div className={styles.welcomeBottomBar} />
            </div>
          ) : null}

          {isBooted &&
            desktopFolders.map((folder) => {
              const position = folderPositions[folder.id] || { row: 0, col: 0 }
              const isSelected = selectedIcon === folder.id || (activeFolder === folder.id && !isMinimized)
              return (
                <button
                  key={`${folder.id}-${refreshTick}`}
                  className={`${styles.desktopIcon} ${isSelected ? styles.desktopIconSelected : ""}`}
                  style={{ "--icon-row": position.row, "--icon-col": position.col }}
                  onClick={() => handleIconClick(folder.id)}
                  onDoubleClick={() => openFolder(folder.id)}
                  aria-label={`Open ${folder.label} folder`}
                >
                  <FolderIconFor id={folder.id} isTrashEmpty={trashItems.length === 0} />
                  <span>{folder.label}</span>
                </button>
              )
            })}

          {isBooted && activeFolder && !isMinimized ? (
            <section
              key={activeFolder}
              className={`${styles.explorerWindow} ${explorerClosing ? styles.explorerClosing : styles.explorerOpening} ${isDragging ? styles.explorerDragging : ""} ${isExplorerMaximized ? styles.explorerMaximized : ""}`}
              style={{ translate: isExplorerMaximized ? "none" : `${windowOffset.x}px ${windowOffset.y}px` }}
              role="dialog"
              aria-labelledby="explorer-title"
            >
              <header
                className={styles.explorerBar}
                onPointerDown={handleTitlePointerDown}
                onDoubleClick={(event) => {
                  if (!event.target.closest("button")) setIsExplorerMaximized((prev) => !prev)
                }}
                onPointerMove={handleTitlePointerMove}
                onPointerUp={handleTitlePointerUp}
                onPointerCancel={handleTitlePointerUp}
              >
                <div className={styles.explorerTitleGroup}>
                  <FolderIconFor id={activeFolder} isTrashEmpty={trashItems.length === 0} />
                  <strong id="explorer-title">{currentFolder?.label || "Folder"}</strong>
                </div>
                <div className={styles.explorerControls}>
                  <button
                    className={styles.explorerMinimize}
                    onClick={() => setIsMinimized(true)}
                    aria-label="Minimize folder window"
                    title="Minimize"
                  >
                    _
                  </button>
                  <button
                    className={styles.explorerMaximize}
                    onClick={() => setIsExplorerMaximized((prev) => !prev)}
                    aria-label={isExplorerMaximized ? "Restore folder window" : "Maximize folder window"}
                    title={isExplorerMaximized ? "Restore" : "Maximize"}
                  >
                    {isExplorerMaximized ? "❐" : "□"}
                  </button>
                  <button
                    className={styles.explorerClose}
                    onClick={closeFolder}
                    aria-label="Close folder window"
                    title="Close window"
                  >
                    ✕
                  </button>
                </div>
              </header>
              <div className={styles.explorerToolbar}>
                <span><u>F</u>ile</span>
                <span><u>E</u>dit</span>
                <span><u>V</u>iew</span>
                <span><u>F</u>avorites</span>
                <span><u>T</u>ools</span>
              </div>
              <div className={styles.explorerAddressBar}>
                <span className={styles.addressLabel}>Address</span>
                <div className={styles.addressInput}>
                  C:\Documents and Settings\Desktop\{currentFolder?.label || activeFolder}
                </div>
              </div>
              <div className={styles.explorerLayout}>
                {renderTaskPane()}
                <div className={styles.explorerBody}>{renderExplorerContent()}</div>
              </div>
              <div className={styles.explorerStatus}>
                <span>
                  {getItemCount()} {getItemCount() === 1 ? "object" : "objects"}
                </span>
                <span>{currentPhoto ? currentPhoto.caption : "My Computer"}</span>
              </div>
            </section>
          ) : null}

          {contextMenu ? (
            <ul
              data-context-menu
              className={styles.contextMenu}
              style={{ left: contextMenu.x, top: contextMenu.y }}
              role="menu"
            >
              <li>
                <button role="menuitem" onClick={refreshDesktop}>Refresh</button>
              </li>
              <li>
                <button role="menuitem" onClick={cycleWallpaper}>
                  Wallpaper: {wallpapers[wallpaperIndex].label} &rarr; {wallpapers[(wallpaperIndex + 1) % wallpapers.length].label}
                </button>
              </li>
              <li className={styles.contextSeparator} role="separator" />
              {desktopFolders.map((folder) => (
                <li key={folder.id}>
                  <button role="menuitem" onClick={() => openFolder(folder.id)}>Open {folder.label}</button>
                </li>
              ))}
            </ul>
          ) : null}

          {isCalendarOpen ? (
            <div ref={calendarRef} className={styles.calendarPopup} role="dialog" aria-label="Calendar">
              <p className={styles.calendarTitle}>
                {now.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
              </p>
              <div className={styles.calendarGrid}>
                {WEEKDAYS.map((day, index) => (
                  <span key={`w-${index}`} className={styles.calendarWeekday}>{day}</span>
                ))}
                {buildCalendar(now).map((day, index) => (
                  <span
                    key={`d-${index}`}
                    className={day === now.getDate() ? styles.calendarToday : undefined}
                  >
                    {day ?? ""}
                  </span>
                ))}
              </div>
              <p className={styles.calendarTime}>
                {now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" })}
              </p>
            </div>
          ) : null}

          {balloon ? (
            <button type="button" className={styles.balloon} onClick={() => setBalloon(null)}>
              <strong>{balloon.title}</strong>
              <span>{balloon.body}</span>
            </button>
          ) : null}

          {isStartMenuOpen ? (
            <div ref={startMenuRef} className={styles.startMenu}>
              <div className={styles.startMenuHeader}>
                <div className={styles.startMenuAvatar} aria-hidden="true">
                  🙂
                </div>
                <span>Guest</span>
              </div>
              <div className={styles.startMenuBody}>
                <div className={styles.startMenuColumnMain}>
                  {desktopFolders.map((folder) => (
                    <button key={folder.id} onClick={() => openFolder(folder.id)}>
                      <FolderIconFor id={folder.id} isTrashEmpty={trashItems.length === 0} />
                      {folder.label}
                    </button>
                  ))}
                </div>
                <div className={styles.startMenuColumnSide}>
                  <button type="button" onClick={() => openFolder("photos")}>My Pictures</button>
                  <button type="button" onClick={openDisplayProperties}>Control Panel</button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsStartMenuOpen(false)
                      setBalloon({ title: "Help and Support", body: "Double-click icons to open them. F5 refreshes, Esc closes." })
                      window.clearTimeout(balloonTimeoutRef.current)
                      balloonTimeoutRef.current = window.setTimeout(() => setBalloon(null), BALLOON_VISIBLE_MS)
                    }}
                  >
                    Help and Support
                  </button>
                </div>
              </div>
              <div className={styles.startMenuFooter}>
                <button type="button" className={styles.startMenuLogOff} disabled title="Not available on a fake desktop">
                  Log Off
                </button>
                <button
                  type="button"
                  className={styles.startMenuTurnOff}
                  onClick={() => setShutdownStage("confirm")}
                >
                  Turn Off Computer
                </button>
              </div>
            </div>
          ) : null}

          {isDisplayOpen ? (
            <div className={styles.shutdownBackdrop} onClick={() => setIsDisplayOpen(false)}>
              <div
                className={styles.displayDialog}
                role="dialog"
                aria-label="Display Properties"
                onClick={(event) => event.stopPropagation()}
              >
                <p className={styles.shutdownTitle}>Display Properties</p>
                <p className={styles.displayHint}>Choose a desktop background:</p>
                <div className={styles.displayChoices}>
                  {wallpapers.map((wallpaper, index) => (
                    <button
                      key={wallpaper.id}
                      type="button"
                      className={`${styles.displayChoice} ${index === wallpaperIndex ? styles.displayChoiceActive : ""}`}
                      onClick={() => setWallpaperIndex(index)}
                      aria-pressed={index === wallpaperIndex}
                    >
                      <span className={`${styles.displaySwatch} ${styles[`swatch_${wallpaper.id}`]}`} />
                      {wallpaper.label}
                    </button>
                  ))}
                </div>
                <button className={styles.shutdownCancel} onClick={() => setIsDisplayOpen(false)}>
                  OK
                </button>
              </div>
            </div>
          ) : null}

          {shutdownStage === "confirm" ? (
            <div className={styles.shutdownBackdrop}>
              <div className={styles.shutdownDialog} role="dialog" aria-label="Turn off computer">
                <p className={styles.shutdownTitle}>Turn off computer</p>
                <div className={styles.shutdownOptions}>
                  <button onClick={handleStandBy}>
                    <span className={styles.shutdownIconStandby} aria-hidden="true" />
                    Stand By
                  </button>
                  <button onClick={handleTurnOff}>
                    <span className={styles.shutdownIconOff} aria-hidden="true" />
                    Turn Off
                  </button>
                  <button onClick={handleRestart}>
                    <span className={styles.shutdownIconRestart} aria-hidden="true" />
                    Restart
                  </button>
                </div>
                <button className={styles.shutdownCancel} onClick={() => setShutdownStage(null)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {shutdownStage === "shutting-down" || shutdownStage === "restarting" ? (
            <div className={styles.powerScreen}>
              <p>{shutdownStage === "shutting-down" ? "Windows is shutting down..." : "Windows is restarting..."}</p>
            </div>
          ) : null}

          {isStandbyFlashing ? <div className={styles.standbyFlash} /> : null}
        </div>
      </div>

      <footer className={styles.taskbar}>
        <button
          ref={startButtonRef}
          className={`${styles.startButton} ${isStartMenuOpen ? styles.startButtonActive : ""}`}
          onClick={() => {
            setIsCalendarOpen(false)
            setContextMenu(null)
            setIsStartMenuOpen((prev) => !prev)
          }}
        >
          <IconWindowsFlag size={15} /> start
        </button>
        <div className={styles.taskbarItems}>
          {activeFolder ? (
            <button
              key={activeFolder}
              className={`${styles.taskbarButton} ${!isMinimized ? styles.taskbarButtonActive : ""}`}
              onClick={handleTaskbarClick}
            >
              <FolderIconFor id={activeFolder} isTrashEmpty={trashItems.length === 0} />
              <span className={styles.taskLabel}>{currentFolder?.label || activeFolder}</span>
            </button>
          ) : null}
        </div>
        <div className={styles.systemTray}>
          <button
            type="button"
            className={styles.trayButton}
            onClick={() => setIsMuted((prev) => !prev)}
            aria-pressed={isMuted}
            aria-label={isMuted ? "Unmute" : "Mute"}
            title={isMuted ? "Volume: muted" : "Volume: on"}
          >
            {isMuted ? "🔇" : "🔊"}
          </button>
          <button
            ref={clockRef}
            type="button"
            className={styles.trayButton}
            title={formatTrayDate(now)}
            aria-expanded={isCalendarOpen}
            onClick={() => {
              setIsStartMenuOpen(false)
              setContextMenu(null)
              setIsCalendarOpen((prev) => !prev)
            }}
          >
            <span className={styles.clock}>{formatClock(now)}</span>
          </button>
        </div>
      </footer>
    </section>
  )
}
