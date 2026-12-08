import { useState, useMemo, useEffect, useCallback, Fragment } from 'react'
import PropTypes from 'prop-types'
import {
  Search,
  Download,
  Star,
  Eye,
  Flag,
  EyeOff,
  ShieldCheck,
  Trash2,
  Clock,
  ChevronRight,
  RefreshCw,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import './AdminReviews.css'

const PAGE_SIZE = 4
const TABS = [
  { key: 'all',       label: 'All reviews' },
  { key: 'published', label: 'Published' },
  { key: 'flagged',   label: 'Flagged' },
  { key: 'hidden',    label: 'Hidden' },
  { key: 'removed',   label: 'Removed' },
  { key: 'pending',   label: 'Pending' },
]

// ── CSV helpers ──────────────────────────────────────────────
function escapeCsvField(field) {
  if (field === null || field === undefined) return ''
  const str = String(field)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"'
  }
  return str
}
function buildCsv(headers, rows) {
  return [headers, ...rows].map(r => r.map(escapeCsvField).join(',')).join('\n')
}
function downloadCsv(csvContent, filename) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

// ── Small components ─────────────────────────────────────────
function Stars({ rating }) {
  return (
    <span className="an-stars" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={13}
          className={i <= rating ? 'an-star-on' : 'an-star-off'}
          fill={i <= rating ? 'currentColor' : 'none'}
        />
      ))}
    </span>
  )
}
Stars.propTypes = { rating: PropTypes.number.isRequired }

const STATE_META = {
  published: { label: 'Published', icon: ShieldCheck },
  flagged:   { label: 'Flagged',   icon: Flag },
  hidden:    { label: 'Hidden',    icon: EyeOff },
  removed:   { label: 'Removed',   icon: Trash2 },
  pending:   { label: 'Pending',   icon: Clock },
}
const stateMetaOf = state => STATE_META[state] || { label: state || 'Unknown', icon: null }

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

// ── Main Component ───────────────────────────────────────────
export default function AdminReviews() {
  const [reviews, setReviews]       = useState([])
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState('')
  const [updating, setUpdating]     = useState(null) // reviewId being saved
  const [activeTab, setActiveTab]   = useState('all')
  const [search, setSearch]         = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [viewing, setViewing]       = useState(null)
  const [exportDone, setExportDone] = useState(false)

  // ── Fetch from backend ───────────────────────────────────────
  const loadReviews = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/reviews')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not load reviews'))
      const rows = await res.json()
      setReviews(
        (Array.isArray(rows) ? rows : []).map(r => ({
          // Backend returns either `id` (AdminReviewDto) or `reviewId` (Review entity)
          id:       r.id ?? r.reviewId,
          customer: r.customerName  || 'Unknown',
          item:     r.itemTitle     || '—',
          rating:   r.rating        ?? 0,
          date:     formatDate(r.createdAt),
          state:    (r.status       || 'pending').toLowerCase(),
          excerpt:  r.message       || '',
          email:    r.customerEmail || '',
        }))
      )
    } catch (err) {
      setError(err.message || 'Could not load reviews')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadReviews() }, [loadReviews])

  // ── Status update ────────────────────────────────────────────
  async function updateStatus(reviewId, newStatus) {
    setUpdating(reviewId)
    try {
      const res = await apiFetch(`/api/admin/reviews/${reviewId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not update status'))
      // Update locally so the row reflects the change without a full reload
      setReviews(prev =>
        prev.map(r => r.id === reviewId ? { ...r, state: newStatus } : r)
      )
      setViewing(null)
    } catch (err) {
      setError(err.message || 'Could not update status')
    } finally {
      setUpdating(null)
    }
  }

  // ── Derived counts ───────────────────────────────────────────
  const counts = useMemo(() => ({
    all:       reviews.length,
    published: reviews.filter(r => r.state === 'published').length,
    flagged:   reviews.filter(r => r.state === 'flagged').length,
    hidden:    reviews.filter(r => r.state === 'hidden').length,
    removed:   reviews.filter(r => r.state === 'removed').length,
    pending:   reviews.filter(r => r.state === 'pending').length,
  }), [reviews])

  const filtered = useMemo(() => {
    return reviews.filter(r => {
      const matchTab = activeTab === 'all' || r.state === activeTab
      const q = search.trim().toLowerCase()
      const matchSearch = q === '' ||
        r.customer.toLowerCase().includes(q) ||
        r.item.toLowerCase().includes(q) ||
        String(r.id).toLowerCase().includes(q)
      return matchTab && matchSearch
    })
  }, [reviews, activeTab, search])

  const totalPages  = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const startIndex  = (currentPage - 1) * PAGE_SIZE
  const pageReviews = filtered.slice(startIndex, startIndex + PAGE_SIZE)
  const endIndex    = Math.min(startIndex + PAGE_SIZE, filtered.length)

  function handleExport() {
    const rows = filtered.map(r => [r.id, r.customer, r.item, `${r.rating}/5`, r.date, stateMetaOf(r.state).label, r.excerpt])
    const csv = buildCsv(['Review ID', 'Customer', 'Item', 'Rating', 'Date', 'State', 'Customer text'], rows)
    downloadCsv(csv, `rentify-reviews-${activeTab}.csv`)
    setExportDone(true)
    setTimeout(() => setExportDone(false), 2200)
  }

  const avgRating = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : '—'

  return (
    <div className="an-root">

      {/* ── Page Header ── */}
      <div className="an-page-header">
        <div>
          <h1 className="an-page-title">Reviews</h1>
          <p className="an-page-subtitle">
            Moderate customer reviews fairly and preserve original customer-authored text.
          </p>
        </div>
        <div className="an-header-controls">
          <div className="an-search-wrap">
            <Search size={15} className="an-search-icon" />
            <input
              className="an-search"
              placeholder="Search customer, item or review ID"
              value={search}
              onChange={e => { setSearch(e.target.value); setCurrentPage(1) }}
            />
          </div>
        </div>
      </div>

      {/* ── Moderation queue card ── */}
      <div className="an-queue-card">
        <div className="an-queue-left">
          <div className="an-queue-icon">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 className="an-queue-title">Moderation queue</h2>
            <p className="an-queue-sub">
              Marketplace average: <strong>{avgRating}</strong> · {counts.flagged} review{counts.flagged !== 1 ? 's' : ''} need{counts.flagged === 1 ? 's' : ''} attention
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="an-export-btn" onClick={loadReviews} title="Refresh reviews">
            <RefreshCw size={15} />
            Refresh
          </button>
          <button
            className={`an-export-btn${exportDone ? ' an-export-done' : ''}`}
            onClick={handleExport}
            disabled={loading}
          >
            <Download size={15} />
            {exportDone ? 'Exported' : 'Export'}
          </button>
        </div>
      </div>

      {error && (
        <div className="auth-error" style={{ margin: '0 0 16px' }} role="alert">{error}</div>
      )}

      {/* ── Main card ── */}
      <div className="an-main-card">
        <div className="an-card-header">
          <div>
            <h2 className="an-card-title">Customer reviews</h2>
            <p className="an-card-subtitle">Original customer text is preserved — moderation only changes visibility.</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="an-tabs-bar">
          {TABS.map(t => (
            <button
              key={t.key}
              className={`an-tab${activeTab === t.key ? ' an-tab-active' : ''}`}
              onClick={() => { setActiveTab(t.key); setCurrentPage(1) }}
            >
              {t.label}
              <span className="an-tab-count">{counts[t.key]}</span>
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="an-table-wrap">
          <table className="an-table">
            <thead>
              <tr>
                <th>Customer / Item</th>
                <th>Rating</th>
                <th>Date</th>
                <th>State</th>
                <th className="an-col-action">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr className="an-empty-row">
                  <td colSpan={5}>
                    <div className="an-empty">
                      <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite' }} />
                      <p>Loading reviews…</p>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr className="an-empty-row">
                  <td colSpan={5}>
                    <div className="an-empty">
                      <ShieldCheck size={30} color="#CBD5E1" />
                      <p>No {activeTab === 'all' ? '' : activeTab + ' '}reviews found</p>
                    </div>
                  </td>
                </tr>
              ) : (
                pageReviews.map(r => {
                  const meta = stateMetaOf(r.state)
                  const StateIcon = meta.icon
                  const isBusy = updating === r.id
                  return (
                    <Fragment key={r.id}>
                      <tr className="an-row">
                        <td>
                          <div className="an-customer-cell">
                            <strong>{r.customer}</strong>
                            <span>{r.item} · #{r.id}</span>
                          </div>
                        </td>
                        <td>
                          <div className="an-rating-cell">
                            <Stars rating={r.rating} />
                            <span className="an-rating-num">{r.rating}/5</span>
                          </div>
                        </td>
                        <td className="an-date-cell">{r.date}</td>
                        <td>
                          <span className={`an-pill an-pill-${r.state || 'pending'}`}>
                            {StateIcon && <StateIcon size={11} />}
                            {meta.label}
                          </span>
                        </td>
                        <td>
                          <div className="an-actions">
                            {(r.state === 'flagged' || r.state === 'hidden') && (
                              <button
                                className="an-btn-review"
                                onClick={() => setViewing(viewing === r.id ? null : r.id)}
                                disabled={isBusy}
                              >
                                Review
                                <ChevronRight size={13} />
                              </button>
                            )}
                            <button
                              className="an-btn-view"
                              onClick={() => setViewing(viewing === r.id ? null : r.id)}
                              disabled={isBusy}
                            >
                              <Eye size={13} />
                              {viewing === r.id ? 'Close' : 'View'}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expandable detail + moderation actions */}
                      {viewing === r.id && (
                        <tr key={r.id + '-detail'} className="an-detail-row">
                          <td colSpan={5}>
                            <div className="an-detail">
                              <span className="an-detail-label">Customer-authored text (original)</span>
                              <p className="an-detail-text">"{r.excerpt || '(no text)'}"</p>

                              {/* Moderation action buttons */}
                              <div className="an-detail-actions">
                                {r.state !== 'published' && (
                                  <button
                                    className="an-mod-btn an-mod-publish"
                                    disabled={isBusy}
                                    onClick={() => updateStatus(r.id, 'published')}
                                  >
                                    <ShieldCheck size={13} />
                                    {isBusy ? 'Saving…' : 'Publish'}
                                  </button>
                                )}
                                {r.state !== 'flagged' && (
                                  <button
                                    className="an-mod-btn an-mod-flag"
                                    disabled={isBusy}
                                    onClick={() => updateStatus(r.id, 'flagged')}
                                  >
                                    <Flag size={13} />
                                    {isBusy ? 'Saving…' : 'Flag'}
                                  </button>
                                )}
                                {r.state !== 'hidden' && (
                                  <button
                                    className="an-mod-btn an-mod-hide"
                                    disabled={isBusy}
                                    onClick={() => updateStatus(r.id, 'hidden')}
                                  >
                                    <EyeOff size={13} />
                                    {isBusy ? 'Saving…' : 'Hide'}
                                  </button>
                                )}
                                {r.state !== 'removed' && (
                                  <button
                                    className="an-mod-btn an-mod-remove"
                                    disabled={isBusy}
                                    onClick={() => updateStatus(r.id, 'removed')}
                                  >
                                    <Trash2 size={13} />
                                    {isBusy ? 'Saving…' : 'Remove'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="an-pagination">
          <span className="an-pagination-label">
            Showing {filtered.length === 0 ? 0 : startIndex + 1}
            {filtered.length > 0 && `–${endIndex}`} of {filtered.length} reviews
          </span>
          <div className="an-pagination-controls">
            <button
              className="an-page-btn"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              Previous
            </button>
            <span className="an-page-num">{currentPage}</span>
            <button
              className="an-page-btn"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
