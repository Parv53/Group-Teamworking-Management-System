import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const DEFAULT_WORDS = ['project', 'assignment', 'discussion', 'event', 'collaboration']
const SWAP_EVERY_MS = 2600
const ANIMATION_MS = 780

// A word that cycles through `words` with a slide + fade (up/down) animation.
// The word itself has a glossy, moving "shine" gradient (see .rotator-word in index.css).
// The wrapper is as wide as the longest word and never changes size, so nothing is clipped or
// shifts while a word slides in or out (the line break after it keeps the sentence stable).
export default function RotatingWord({ words = DEFAULT_WORDS, interval = SWAP_EVERY_MS }) {
  const [index, setIndex] = useState(0)
  const [prevIndex, setPrevIndex] = useState(null)
  const [widths, setWidths] = useState(null)
  const indexRef = useRef(0)
  const clearPrevRef = useRef(null)
  const measureRefs = useRef([])

  // Measure each word once (and again after fonts load / on resize) to find the longest one.
  useLayoutEffect(() => {
    let cancelled = false
    const measure = () => {
      const next = measureRefs.current.map((el) => (el ? el.getBoundingClientRect().width : 0))
      if (!cancelled && next.length > 0 && next.every((w) => w > 0)) setWidths(next)
    }
    measure()
    document.fonts?.ready?.then(measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelled = true
      window.removeEventListener('resize', measure)
    }
  }, [words])

  useEffect(() => {
    if (words.length < 2) return undefined
    const timer = window.setInterval(() => {
      const current = indexRef.current
      const next = (current + 1) % words.length
      indexRef.current = next
      setPrevIndex(current)
      setIndex(next)
      window.clearTimeout(clearPrevRef.current)
      clearPrevRef.current = window.setTimeout(() => setPrevIndex(null), ANIMATION_MS)
    }, interval)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(clearPrevRef.current)
    }
  }, [words, interval])

  return (
    <>
      <span className="rotator" style={widths ? { width: `${Math.max(...widths)}px` } : undefined}>
        {/* Invisible in-flow copy keeps the text baseline aligned with the sentence. */}
        <span className="rotator-sizer" aria-hidden="true">
          {words[index]}
        </span>
        {prevIndex !== null && (
          <span key={`out-${prevIndex}`} className="rotator-word is-exit" aria-hidden="true">
            {words[prevIndex]}
          </span>
        )}
        <span key={`in-${index}`} className="rotator-word is-enter">
          {words[index]}
        </span>
      </span>
      <span className="rotator-measure" aria-hidden="true">
        {words.map((word, i) => (
          <span key={word} ref={(el) => (measureRefs.current[i] = el)}>
            {word}
          </span>
        ))}
      </span>
    </>
  )
}