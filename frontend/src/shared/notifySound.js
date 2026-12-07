let sharedCtx = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedCtx) sharedCtx = new AudioCtx()
  if (sharedCtx.state === 'suspended') sharedCtx.resume().catch(() => { })
  return sharedCtx
}

// Original soft two-note chime for regular unread messages
export function playNotificationSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [587.33, 880] // D5 -> A5

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.09)

      gain.gain.setValueAtTime(0.0001, now + idx * 0.09)
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.09 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.24)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.09)
      osc.stop(now + idx * 0.09 + 0.26)
    })
  } catch {
    // Ignore audio errors if browser autoplay policy blocks sound before interaction
  }
}

// Special bright triple-chime arpeggio when the user is @mentioned
export function playMentionSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [659.25, 830.61, 1174.66] // E5 -> G#5 -> D6

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      const start = now + idx * 0.075
      osc.frequency.setValueAtTime(freq, start)

      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.32)
    })
  } catch {
    // Ignore audio errors if browser autoplay policy blocks sound before interaction
  }
}