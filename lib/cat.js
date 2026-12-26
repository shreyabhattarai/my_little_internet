// The cat has a temper: pet it too much and it leaves for a while

export const CAT_SOUNDS = {
  normal: "/sounds/cat/normal_meow.mp3",
  happy: "/sounds/cat/happy_meow.mp3",
  annoyed: "/sounds/cat/annoyed_meow.mp3"
}

// petting count starts over after this long without a click
export const CAT_CALM_MS = 6000
export const CAT_AWAY_MS = 6000
export const CAT_RETURN_MS = 1800

const CURIOUS_MS = 500
const HAPPY_MS = 900
const ANNOYED_MS = 1600
const HOP_AWAY_MS = 700
const BREATH_MS = 3200

export const INITIAL_CAT = Object.freeze({ mood: "idle", since: 0, pets: 0, lastPetAt: -Infinity })

export function petCat(cat, now) {
  if (cat.mood === "gone") {
    return { cat, sound: null, bubble: "do not disturb. cat business.", hearts: false }
  }

  const pets = now - cat.lastPetAt < CAT_CALM_MS ? cat.pets + 1 : 1
  const react = (mood, sound, bubble, hearts = false) => ({
    cat: { mood, since: now, pets, lastPetAt: now },
    sound,
    bubble,
    hearts
  })

  if (pets === 1) return react("curious", "normal", "mrrp?!")
  if (pets === 2) return react("happy", "happy", "purrr…", true)
  if (pets === 3) return react("happy", "happy", "yes, right there! 😸", true)
  if (pets === 4) return react("annoyed", "annoyed", "hey! personal space.")
  return react("gone", "annoyed", "that's it. i'm out!")
}

export function returnCat(now) {
  return { ...INITIAL_CAT, mood: "returning", since: now }
}

// How to draw the cat right now, offsets are in world pixels from where it sits
export function getCatPose(cat, now, reducedMotion) {
  const pose = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, alpha: 1, peeking: false }
  const elapsed = Math.max(now - cat.since, 0)

  if (reducedMotion) {
    if (cat.mood === "gone") pose.alpha = 0
    if (cat.mood === "annoyed" && elapsed < ANNOYED_MS) {
      pose.scaleX = 1.12
      pose.scaleY = 1.12
    }
    return pose
  }

  if (cat.mood === "gone") {
    const p = Math.min(elapsed / HOP_AWAY_MS, 1)
    pose.x = 90 * p
    pose.y = -45 * Math.sin(Math.PI * p) + 10 * p
    pose.rotation = 0.25 * p
    pose.alpha = p < 0.6 ? 1 : (1 - p) / 0.4
    return pose
  }

  if (cat.mood === "returning" && elapsed < CAT_RETURN_MS) {
    // rise until the eyes show, wait, then come all the way up
    const p = elapsed / CAT_RETURN_MS
    pose.peeking = true
    if (p < 0.3) pose.y = 90 - 45 * (p / 0.3)
    else if (p < 0.7) pose.y = 45
    else pose.y = 45 * (1 - (p - 0.7) / 0.3)
    return pose
  }

  if (cat.mood === "curious" && elapsed < CURIOUS_MS) {
    pose.y = -10 * Math.sin((Math.PI * elapsed) / CURIOUS_MS)
    return pose
  }

  if (cat.mood === "happy" && elapsed < HAPPY_MS) {
    const p = elapsed / HAPPY_MS
    const squish = Math.sin(p * Math.PI * 4) * (1 - p) * 0.1
    pose.scaleX = 1 + squish
    pose.scaleY = 1 - squish
    return pose
  }

  if (cat.mood === "annoyed" && elapsed < ANNOYED_MS) {
    const p = elapsed / ANNOYED_MS
    const strength = Math.min(p * 8, (1 - p) * 4, 1)
    pose.scaleX = 1 + 0.16 * strength
    pose.scaleY = 1 + 0.1 * strength
    pose.x = Math.sin(elapsed / 22) * 2.5 * strength
    return pose
  }

  pose.scaleY = 1 + 0.018 * Math.sin((now / BREATH_MS) * Math.PI * 2)
  return pose
}
