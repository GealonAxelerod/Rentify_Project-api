import { useState, useEffect, useRef } from 'react'
import { ArrowUpRight, MessageCircle, Send, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiFetch, isDemoMode } from '../lib/api'
import { useApp } from '../contexts/AppContext'
import useDraggablePanel from '../hooks/useDraggablePanel'
import './RentalAssistant.css'

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  text: 'Tell me what you need for your next project or occasion, and I\'ll look through current rentals.',
}

export default function RentalAssistant() {
  const { isLoggedIn } = useApp()
  const [isOpen, setIsOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [messages, setMessages] = useState([WELCOME_MESSAGE])
  const historyLoadedRef = useRef(false)
  const {
    panelRef,
    positionStyle: panelPositionStyle,
    handlePointerDown: handlePanelPointerDown,
    handlePointerMove: handlePanelPointerMove,
    handlePointerUp: handlePanelPointerUp,
    handlePointerCancel: handlePanelPointerCancel,
  } = useDraggablePanel({
    storageKey: 'rentify_assistant_panel_position',
    isOpen,
  })
  const [position, setPosition] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('rentify_assistant_position') || 'null')
      if (stored && Number.isFinite(stored.right) && Number.isFinite(stored.bottom)) {
        // Clamp any stale/corrupt saved position so the button is always visible.
        return {
          right: Math.max(8, Math.min(window.innerWidth - 60, stored.right)),
          bottom: Math.max(8, Math.min(window.innerHeight - 60, stored.bottom)),
        }
      }
    } catch {
      return null
    }
    return null
  })
  const [dragging, setDragging] = useState(false)
  const frameRef = useRef(null)
  const toggleRef = useRef(null)
  const dragRef = useRef(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    if (position) localStorage.setItem('rentify_assistant_position', JSON.stringify(position))
  }, [position])

  useEffect(() => {
    if (!isOpen || !isLoggedIn || isDemoMode || historyLoadedRef.current) return
    let cancelled = false
    historyLoadedRef.current = true
    apiFetch('/api/assistant/history')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (cancelled || !data || !Array.isArray(data.history) || data.history.length === 0) return
        const restored = [WELCOME_MESSAGE]
        for (const entry of data.history) {
          if (entry.userMessage) {
            restored.push({ id: `hist-u-${entry.id}`, role: 'user', text: entry.userMessage })
          }
          if (entry.reply) {
            restored.push({
              id: `hist-a-${entry.id}`,
              role: 'assistant',
              text: entry.reply,
              items: Array.isArray(entry.items) ? entry.items : [],
            })
          }
        }
        setMessages(restored)
      })
      .catch(() => { historyLoadedRef.current = false })
    return () => { cancelled = true }
  }, [isOpen, isLoggedIn])

  // Drag handling: while moving we write styles straight to the fixed container
  // (frameRef) so React never re-renders mid-drag → no dropped frames.
  // Position is committed to state (and localStorage) once on pointer up.
  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const rect = toggleRef.current?.getBoundingClientRect()
    if (!rect) return
    dragRef.current = { x: event.clientX, y: event.clientY, right: rect.right, bottom: rect.bottom, moved: false }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const handlePointerMove = (event) => {
    const drag = dragRef.current
    if (!drag || !frameRef.current) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      drag.moved = true
      setDragging(true)
    }
    if (drag.moved) {
      const size = frameRef.current.offsetWidth
      // right/bottom are distances from viewport edges: moving cursor right/down shrinks them.
      const DAMP = 0.8 // slight slowdown for smoother drag feel
      const right = Math.max(8, Math.min(window.innerWidth - size, drag.right - dx * DAMP))
      const bottom = Math.max(8, Math.min(window.innerHeight - size, drag.bottom - dy * DAMP))
      frameRef.current.style.right = `${right}px`
      frameRef.current.style.bottom = `${bottom}px`
    }
  }

  const handlePointerUp = () => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag) return
    if (drag.moved) {
      suppressClick.current = true
      setPosition({
        right: parseFloat(frameRef.current?.style.right) || 20,
        bottom: parseFloat(frameRef.current?.style.bottom) || 20,
      })
    }
    setDragging(false)
  }

  const handlePointerCancel = () => {
    dragRef.current = null
    setDragging(false)
  }

  const handleToggleClick = () => {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    setIsOpen(open => !open)
  }

  const sendMessage = async (event) => {
    event.preventDefault()
    const text = message.trim()
    if (!text || isLoading) return
    setMessage('')
    setIsLoading(true)
    setMessages(previous => [...previous, { id: `user-${Date.now()}`, role: 'user', text }])
    try {
      const response = await apiFetch('/api/assistant/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Recommendations are unavailable right now.')
      setMessages(previous => [...previous, {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        items: data.items,
      }])
    } catch (error) {
      setMessages(previous => [...previous, {
        id: `error-${Date.now()}`,
        role: 'assistant',
        text: error.message || 'I could not load recommendations. Please try again.',
      }])
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div
      className="rental-assistant"
      ref={frameRef}
      style={position ? { right: `${position.right}px`, bottom: `${position.bottom}px` } : undefined}
    >
      {isOpen && (
        <section
          className="assistant-panel"
          ref={panelRef}
          style={panelPositionStyle}
          aria-label="Rental recommendations"
        >
          <header
            className="assistant-header"
            onPointerDown={handlePanelPointerDown}
            onPointerMove={handlePanelPointerMove}
            onPointerUp={handlePanelPointerUp}
            onPointerCancel={handlePanelPointerCancel}
          >
            <div><strong>AI Rental Assistant</strong><span>AI-powered recommendations from current listings</span></div>
            <button type="button" onClick={() => setIsOpen(false)} aria-label="Close rental helper"><X size={19} /></button>
          </header>
          <div className="assistant-messages" aria-live="polite">
            {messages.map(entry => (
              <div className={`assistant-message assistant-message-${entry.role}`} key={entry.id}>
                <p>{entry.text}</p>
                {entry.items?.map(item => (
                  <Link className="assistant-item" to={`/item/${item.id}`} key={item.id} onClick={() => setIsOpen(false)}>
                    <img src={item.image} alt="" />
                    <span><strong>{item.title}</strong><small>₱{Number(item.price).toFixed(0)} / {item.pricePeriod || 'day'}</small></span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            ))}
            {isLoading && <p className="assistant-loading" role="status">Looking through listings…</p>}
          </div>
          <form className="assistant-form" onSubmit={sendMessage}>
            <input
              aria-label="Describe what you want to rent"
              placeholder="What are you looking to rent?"
              maxLength={500}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={isLoading}
            />
            <button type="submit" aria-label="Send message" disabled={isLoading || !message.trim()}><Send size={17} /></button>
          </form>
          <p className="assistant-disclaimer">{isDemoMode ? 'Demo mode: AI recommendations use sample listings in your browser.' : 'AI-generated responses from current listings. Does not make final booking decisions. Don\'t include sensitive information.'}</p>
        </section>
      )}
      <button
        ref={toggleRef}
        className={`assistant-toggle${dragging ? ' is-dragging' : ''}`}
        type="button"
        aria-label={isOpen ? 'Close rental helper' : 'Ask for rental recommendations'}
        aria-expanded={isOpen}
        onClick={handleToggleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {isOpen ? <X size={24} /> : <MessageCircle size={24} />}
      </button>
    </div>
  )
}
