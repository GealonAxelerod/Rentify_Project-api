import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import {
  MessageSquare,
  RefreshCw,
  SendHorizonal,
  CheckCircle2,
  RotateCcw,
  Inbox,
  Clock,
  Paperclip,
  X,
} from 'lucide-react'
import { useApp } from '../../contexts/AppContext'
import { apiFetch, isDemoMode } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import {
  getStaffComplaintThreads,
  replyToComplaint,
  resolveComplaint,
  reopenComplaint,
} from '../../lib/staffMessages'
// Shared rr-* shell classes (page header, cards, tabs, status badges)
import '../adminpages/AdminRentalRequests.css'
import './StaffMessages.css'

const STATUS_TABS = [
  { key: 'all',      label: 'All',      color: 'blue'   },
  { key: 'open',     label: 'Open',     color: 'orange' },
  { key: 'resolved', label: 'Resolved', color: 'green'  },
]

const statusBadge = status =>
  status === 'open'
    ? { className: 'rr-status-pending', label: 'Open' }
    : { className: 'rr-status-accepted', label: 'Resolved' }

const isImageAttachment = (url, name) => /\.(png|jpe?g|gif|webp)$/i.test(name || url || '')

const timeAgoLabel = iso => {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export default function StaffMessages() {
  const { user, addNotification } = useApp()
  const [threads, setThreads] = useState([])
  const [activeTab, setActiveTab] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [drafts, setDrafts] = useState({})
  const [attachments, setAttachments] = useState({})
  const [sending, setSending] = useState(null)
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  const loadThreads = useCallback(async () => {
    try {
      if (isDemoMode) {
        setThreads(getStaffComplaintThreads())
        return
      }
      const res = await apiFetch('/api/staff/messages')
      if (!res.ok) {
        throw new Error(await getApiErrorMessage(res, 'Could not load the staff inbox'))
      }
      const data = await res.json()
      setThreads(Array.isArray(data.threads) ? data.threads : [])
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load the staff inbox')
    }
  }, [])

  useEffect(() => {
    loadThreads()
    const handleUpdated = () => loadThreads()
    window.addEventListener('storage', handleUpdated)
    window.addEventListener('rentify:staff-messages-updated', handleUpdated)
    if (isDemoMode) {
      return () => {
        window.removeEventListener('storage', handleUpdated)
        window.removeEventListener('rentify:staff-messages-updated', handleUpdated)
      }
    }
    const timer = window.setInterval(loadThreads, 5000)
    window.addEventListener('focus', handleUpdated)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', handleUpdated)
      window.removeEventListener('storage', handleUpdated)
      window.removeEventListener('rentify:staff-messages-updated', handleUpdated)
    }
  }, [loadThreads])

  // Keep a thread selected whenever the list changes (e.g. live update).
  useEffect(() => {
    if (threads.length === 0) return
    const exists = threads.some(thread => thread.id === selectedId)
    if (!exists) {
      const firstOpen = threads.find(thread => thread.status === 'open')
      setSelectedId((firstOpen || threads[0]).id)
    }
  }, [threads, selectedId])

  const counts = useMemo(() => ({
    all: threads.length,
    open: threads.filter(thread => thread.status === 'open').length,
    resolved: threads.filter(thread => thread.status === 'resolved').length,
  }), [threads])

  const visible = threads.filter(thread => activeTab === 'all' || thread.status === activeTab)
  const selected = threads.find(thread => thread.id === selectedId) || null

  async function sendReply(thread) {
    const text = (drafts[thread.id] || '').trim()
    const attachment = attachments[thread.id] || null
    if (!text && !attachment) return
    setSending(thread.id)
    setError('')
    try {
      if (isDemoMode) {
        replyToComplaint(thread.id, text || `[Attachment: ${attachment?.name}]`, user?.name || 'Rentify Staff')
      } else if (attachment) {
        const body = new FormData()
        body.append('text', text)
        body.append('attachment', attachment)
        const res = await apiFetch(`/api/staff/messages/${encodeURIComponent(thread.id)}/reply-with-attachment`, {
          method: 'POST',
          body,
        })
        if (!res.ok) {
          throw new Error(await getApiErrorMessage(res, 'Unable to send this reply'))
        }
      } else {
        const res = await apiFetch(`/api/staff/messages/${encodeURIComponent(thread.id)}/reply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        })
        if (!res.ok) {
          throw new Error(await getApiErrorMessage(res, 'Unable to send this reply'))
        }
      }
      setDrafts(previous => ({ ...previous, [thread.id]: '' }))
      setAttachments(previous => ({ ...previous, [thread.id]: null }))
      if (fileInputRef.current) fileInputRef.current.value = ''
      await loadThreads()
      addNotification({
        type: 'staff_complaint_reply',
        customerId: thread.customerEmail,
        title: 'Complaint reply sent',
        message: `You replied to ${thread.customerName} about “${thread.subject}”.`,
      })
    } catch (err) {
      setError(err.message || 'Unable to send this reply')
    } finally {
      setSending(null)
    }
  }

  async function setStatus(thread, status) {
    setError('')
    try {
      if (isDemoMode) {
        if (status === 'resolved') resolveComplaint(thread.id)
        else reopenComplaint(thread.id)
      } else {
        const res = await apiFetch(`/api/staff/messages/${encodeURIComponent(thread.id)}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        })
        if (!res.ok) {
          throw new Error(await getApiErrorMessage(res, 'Unable to update this complaint'))
        }
      }
      await loadThreads()
    } catch (err) {
      setError(err.message || 'Unable to update this complaint')
    }
  }

  return (
    <div className="rr-root sm-root">

      {/* Page header */}
      <div className="rr-page-header">
        <div>
          <h1 className="rr-page-title">Messages &amp; Complaints</h1>
          <p className="rr-page-subtitle">
            Customers who need help reach the staff team here — read, reply, then resolve.
          </p>
        </div>
        <div className="rr-header-controls">
          <button className="rr-filter-btn" onClick={loadThreads}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="auth-error" style={{ margin: '0 20px 12px' }} role="alert">{error}</div>}

      {/* Two-pane layout: thread list + conversation */}
      <div className="sm-panes">

        {/* ── Left: thread list ── */}
        <div className="rr-main-card sm-list-card">
          <div className="rr-card-header">
            <div>
              <h2 className="rr-card-title">Inbox</h2>
              <p className="rr-card-subtitle">{counts.open} open · {counts.resolved} resolved</p>
            </div>
          </div>

          <div className="rr-tabs-bar">
            {STATUS_TABS.map(tab => (
              <button
                key={tab.key}
                className={`rr-tab ${activeTab === tab.key ? 'rr-tab-active' : ''}`}
                onClick={() => setActiveTab(tab.key)}
                data-color={tab.color}
              >
                {tab.label}
                <span className={`rr-tab-count rr-tc-${tab.color}`}>{counts[tab.key]}</span>
              </button>
            ))}
          </div>

          <div className="sm-list">
            {visible.length === 0 ? (
              <div className="rr-empty">
                <Inbox size={36} color="#CBD5E1" />
                <p>No {activeTab === 'all' ? '' : activeTab + ' '}complaints</p>
              </div>
            ) : visible.map(thread => {
              const badge = statusBadge(thread.status)
              const lastMessage = thread.messages[thread.messages.length - 1]
              return (
                <button
                  key={thread.id}
                  className={`sm-thread ${selectedId === thread.id ? 'sm-thread-active' : ''}`}
                  onClick={() => setSelectedId(thread.id)}
                >
                  <div className="sm-thread-top">
                    <span className="sm-thread-name">{thread.customerName}</span>
                    <span className={`rr-status-badge ${badge.className}`}>{badge.label}</span>
                  </div>
                  <p className="sm-thread-subject">{thread.subject}</p>
                  <div className="sm-thread-bottom">
                    <span className="sm-thread-preview">{lastMessage?.text}</span>
                    <span className="sm-thread-time">{timeAgoLabel(lastMessage?.sentAt)}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* ── Right: conversation ── */}
        <div className="rr-main-card sm-convo-card">
          {!selected ? (
            <div className="sm-convo-empty">
              <MessageSquare size={40} color="#CBD5E1" />
              <p>Select a complaint thread to read it and reply.</p>
            </div>
          ) : (
            <div className="sm-convo" data-thread={selected.id}>
              <div className="sm-convo-header">
                <div>
                  <h2 className="sm-convo-subject">{selected.subject}</h2>
                  <p className="sm-convo-meta">
                    {selected.customerName} · {selected.customerEmail} ·
                    opened {timeAgoLabel(selected.createdAt)}
                  </p>
                </div>
                <div className="sm-convo-actions">
                  {selected.status === 'open' ? (
                    <button className="sm-btn sm-btn-resolve" onClick={() => setStatus(selected, 'resolved')}>
                      <CheckCircle2 size={14} /> Resolve
                    </button>
                  ) : (
                    <button className="sm-btn sm-btn-reopen" onClick={() => setStatus(selected, 'open')}>
                      <RotateCcw size={14} /> Reopen
                    </button>
                  )}
                </div>
              </div>

              <div className="sm-convo-threadlist">
                {selected.messages.map(message => (
                  <div
                    key={message.id}
                    className={`sm-message ${message.from === 'staff' ? 'sm-message-staff' : 'sm-message-customer'}`}
                  >
                    <div className="sm-message-bubble">
                      {message.text && <div>{message.text}</div>}
                      {message.attachmentUrl && (
                        isImageAttachment(message.attachmentUrl, message.attachmentName) ? (
                          <a
                            href={message.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'block', marginTop: message.text ? 6 : 0 }}
                          >
                            <img
                              src={message.attachmentUrl}
                              alt={message.attachmentName || 'Attachment'}
                              style={{ maxWidth: 240, maxHeight: 180, borderRadius: 8, objectFit: 'cover', display: 'block' }}
                            />
                          </a>
                        ) : (
                          <a
                            href={message.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: message.text ? 6 : 0, color: 'inherit', textDecoration: 'underline' }}
                          >
                            <Paperclip size={13} />
                            {message.attachmentName || 'Download attachment'}
                          </a>
                        )
                      )}
                    </div>
                    <div className="sm-message-meta">
                      <span>{message.senderName}</span>
                      <span className="sm-message-time">
                        <Clock size={11} /> {timeAgoLabel(message.sentAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Reply box (open threads only) */}
              {selected.status === 'open' ? (
                <div className="sm-reply">
                  <textarea
                    rows={3}
                    placeholder={`Reply to ${selected.customerName}…`}
                    value={drafts[selected.id] || ''}
                    onChange={event => setDrafts(previous => ({ ...previous, [selected.id]: event.target.value }))}
                    aria-label="Complaint reply"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                    style={{ display: 'none' }}
                    onChange={event => {
                      const file = event.target.files?.[0] || null
                      setAttachments(previous => ({ ...previous, [selected.id]: file }))
                    }}
                  />
                  {attachments[selected.id] && (
                    <div style={{
                      display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8,
                      padding: '4px 10px', borderRadius: 8, fontSize: 12,
                      background: 'rgba(59, 130, 246, 0.12)', color: 'var(--ink-1)',
                    }}>
                      <Paperclip size={13} />
                      <span>{attachments[selected.id].name}</span>
                      <button
                        type="button"
                        aria-label="Remove attachment"
                        onClick={() => {
                          setAttachments(previous => ({ ...previous, [selected.id]: null }))
                          if (fileInputRef.current) fileInputRef.current.value = ''
                        }}
                        style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )}
                  <div className="sm-reply-actions">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <button
                        type="button"
                        className="rr-filter-btn"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={sending === selected.id}
                      >
                        <Paperclip size={14} /> Attach file
                      </button>
                      <span className="sm-reply-hint">Replies stay inside this thread — the customer sees them in their complaint status.</span>
                    </div>
                    <button
                      className="sm-btn sm-btn-send"
                      disabled={sending === selected.id || (!(drafts[selected.id] || '').trim() && !attachments[selected.id])}
                      onClick={() => sendReply(selected)}
                    >
                      {sending === selected.id ? 'Sending…' : (
                        <>
                          <SendHorizonal size={14} /> Send reply
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="sm-convo-resolved-note">
                  <CheckCircle2 size={16} color="#059669" />
                  This complaint is resolved. Reopen it to keep the conversation going.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

    </div>
  )
}
