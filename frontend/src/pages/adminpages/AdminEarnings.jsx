import { useState, useMemo, useEffect, useCallback } from 'react'
import PropTypes from 'prop-types'
import {
  Wallet,
  Download,
  TrendingUp,
  RefreshCw,
  X,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import './AdminEarnings.css'

const RANGE_TABS = [
  { key: '7days',  label: '7 days' },
  { key: '30days', label: '30 days' },
  { key: '90days', label: '90 days' },
]

const CATEGORY_COLORS = ['var(--primary)', 'var(--highlight)', 'var(--navy)', '#10B981', '#F97316']

// ── CSV helpers (mirrors AdminOverview) ─────────────────────
function escapeCsvField(field) {
  if (field === null || field === undefined) return ''
  const str = String(field)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"'
  }
  return str
}
function buildCsv(headers, rows) {
  const headerLine = headers.map(escapeCsvField).join(',')
  const rowLines = rows.map((row) => row.map(escapeCsvField).join(','))
  return [headerLine, ...rowLines].join('\n')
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

function formatPHP(n) {
  return '₱' + Number(n || 0).toLocaleString()
}

// ── Bar chart (mirrors AdminOverview) ───────────────────────
function EarningsBarChart({ data }) {
  const max = Math.max(...data.map((d) => d.value))
  return (
    <div className="ae-bar-chart">
      {data.map((d) => (
        <div key={d.label} className="ae-bar-col">
          <div className="ae-bar-wrap">
            <div
              className="ae-bar-fill"
              style={{ height: `${Math.round((d.value / max) * 100)}%` }}
              title={formatPHP(d.value)}
            />
          </div>
          <span className="ae-bar-label">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

EarningsBarChart.propTypes = {
  data: PropTypes.arrayOf(PropTypes.shape({
    label: PropTypes.string,
    value: PropTypes.number,
  })).isRequired,
}// ── Main Component ───────────────────────────────────────────
export default function AdminEarnings() {
  const [range, setRange] = useState('7days')
  const [exportDone, setExportDone] = useState(false)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalStatus, setModalStatus] = useState(null)
  const [bookings, setBookings] = useState([])
  const [bookingsLoading, setBookingsLoading] = useState(false)
  const [bookingsError, setBookingsError] = useState(null)

  const openStatusModal = async (status) => {
    setModalStatus(status)
    setBookingsError(null)
    if (bookings.length === 0) {
      setBookingsLoading(true)
      try {
        const res = await apiFetch('/api/admin/bookings')
        if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load rental history'))
        const list = await res.json()
        setBookings(Array.isArray(list) ? list : [])
      } catch (err) {
        setBookingsError(err.message || 'Could not load rental history')
      } finally {
        setBookingsLoading(false)
      }
    }
  }

  const filteredBookings = useMemo(() => {
    if (!modalStatus) return []
    const target = modalStatus.toLowerCase()
    return bookings.filter((b) => (b.status || '').toLowerCase() === target)
  }, [bookings, modalStatus])

  const loadEarnings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/earnings')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not load earnings'))
      setData(await res.json())
    } catch (err) {
      setError(err.message || 'Could not load earnings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadEarnings() }, [loadEarnings])

  // Build chart data from real monthly earnings; fallback to empty array while loading
  const monthlyEarnings = useMemo(() => data?.monthlyEarnings ?? [], [data])
  const revenueByCategory = useMemo(() => data?.revenueByCategory ?? [], [data])
  const totalEarnings = data?.totalEarnings ?? 0

  // For 7-day / 30-day views use the last months sliced from monthly data;
  // for 90-day show all available months (up to 3).
  const earningsChartData = useMemo(() => {
    if (!monthlyEarnings.length) return []
    if (range === '7days') {
      const last = monthlyEarnings[monthlyEarnings.length - 1]
      return last ? [{ label: last.month, value: last.revenue }] : []
    }
    if (range === '30days') return monthlyEarnings.slice(-2).map(m => ({ label: m.month, value: m.revenue }))
    return monthlyEarnings.slice(-3).map(m => ({ label: m.month, value: m.revenue }))
  }, [monthlyEarnings, range])

  const rangeTotal = useMemo(
    () => earningsChartData.reduce((sum, d) => sum + d.value, 0),
    [earningsChartData]
  )

  // Build category percentages for the bar display
  const categoryRows = useMemo(() => {
    const totalRev = revenueByCategory.reduce((s, c) => s + c.revenue, 0)
    return revenueByCategory.map((c, i) => ({
      label: c.category,
      pct: totalRev > 0 ? Math.round((c.revenue / totalRev) * 100) : 0,
      color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
    }))
  }, [revenueByCategory])

  function handleExport() {
    const csv = buildCsv(
      ['Month', 'Revenue (PHP)'],
      monthlyEarnings.map(m => [m.month, m.revenue])
    )
    downloadCsv(csv, `rentify-earnings-${range}.csv`)
    setExportDone(true)
    setTimeout(() => setExportDone(false), 2200)
  }

  if (loading) {
    return (
      <div className="ae-root">
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--muted)' }}>
          Loading earnings…
        </div>
      </div>
    )
  }

  return (
    <div className="ae-root">

      {/* ── Page Header ── */}
      <div className="ae-page-header">
        <div>
          <h1 className="ae-page-title">Earnings &amp; Payments</h1>
          <p className="ae-page-subtitle">
            Rentify Store revenue and category performance.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button className="ae-export-btn" onClick={loadEarnings} title="Refresh">
            <RefreshCw size={15} />
          </button>
          <button
            className={`ae-export-btn${exportDone ? ' ae-export-done' : ''}`}
            onClick={handleExport}
            disabled={!monthlyEarnings.length}
          >
            <Download size={15} />
            {exportDone ? 'Exported' : 'Export'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ color: 'var(--error)', padding: '12px 0', fontSize: '14px' }}>{error}</div>
      )}

      {/* ── Total earnings card ── */}
      <div className="ae-summary-card">
        <div className="ae-summary-left">
          <div className="ae-summary-icon">
            <Wallet size={20} />
          </div>
          <div>
            <h2 className="ae-summary-title">Total earnings</h2>
            <p className="ae-summary-sub">From completed payments</p>
          </div>
        </div>
        <div className="ae-summary-value-group">
          <span className="ae-summary-value">{formatPHP(totalEarnings)}</span>
          <span className="ae-summary-trend">
            <TrendingUp size={14} />
            {data?.activeRentals ?? 0} active · {data?.completedRentals ?? 0} completed
          </span>
        </div>
      </div>

      {/* ── Revenue card ── */}
      <div className="ae-revenue-card">
        <div className="ae-card-header">
          <div>
            <h2 className="ae-card-title">Revenue</h2>
            <p className="ae-card-subtitle">
              {formatPHP(rangeTotal)} for the selected period
            </p>
          </div>
          <div className="ae-range-tabs">
            {RANGE_TABS.map((t) => (
              <button
                key={t.key}
                className={`ae-range-tab${range === t.key ? ' ae-range-tab-active' : ''}`}
                onClick={() => setRange(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ae-chart-area">
          {earningsChartData.length > 0
            ? <EarningsBarChart data={earningsChartData} />
            : <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '32px 0' }}>No revenue data yet.</p>
          }
        </div>

        {/* Revenue by category */}
        {categoryRows.length > 0 && (
          <div className="ae-categories">
            <h3 className="ae-section-title">Revenue by category</h3>
            {categoryRows.map((c) => (
              <div key={c.label} className="ae-category-row">
                <div className="ae-category-head">
                  <span>{c.label}</span>
                  <span>{c.pct}%</span>
                </div>
                <div className="ae-category-track">
                  <div
                    className="ae-category-fill"
                    style={{ width: `${c.pct}%`, background: c.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Rental summary card ── */}
      <div className="ae-payouts-card">
        <div className="ae-card-header">
          <div>
            <h2 className="ae-card-title">Rental summary</h2>
            <p className="ae-card-subtitle">Lifetime rental counts by status</p>
          </div>
        </div>

        <div className="ae-table-wrap">
          <table className="ae-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              {[
                { status: 'Active', count: data?.activeRentals ?? 0 },
                { status: 'Completed', count: data?.completedRentals ?? 0 },
                { status: 'Cancelled', count: data?.cancelledRentals ?? 0 },
              ].map((row) => (
                <tr
                  key={row.status}
                  className="ae-row ae-row-clickable"
                  onClick={() => openStatusModal(row.status)}
                  title={`Click to view ${row.status.toLowerCase()} rentals`}
                >
                  <td>{row.status}</td>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Footer ── */}
      <p className="ae-footer">
        Rentify · Admin workspace · All dates and times in Philippine Standard Time (UTC+8)
      </p>

      {/* ── Rental History Modal ── */}
      {modalStatus && (
        <div className="ae-modal-backdrop" onClick={() => setModalStatus(null)}>
          <div className="ae-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${modalStatus} rentals`}>
            <div className="ae-modal-header">
              <div>
                <h3 className="ae-modal-title">{modalStatus} Rentals</h3>
                <p className="ae-modal-subtitle">Customer rental history with status: {modalStatus}</p>
              </div>
              <button type="button" className="ae-modal-close" onClick={() => setModalStatus(null)} aria-label="Close modal">
                <X size={18} />
              </button>
            </div>

            <div className="ae-modal-body">
              {bookingsLoading ? (
                <p className="ae-modal-empty">Loading rental history…</p>
              ) : bookingsError ? (
                <p className="ae-modal-empty" style={{ color: '#ef4444' }}>{bookingsError}</p>
              ) : filteredBookings.length === 0 ? (
                <p className="ae-modal-empty">No {modalStatus.toLowerCase()} rentals found.</p>
              ) : (
                <table className="ae-table">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Item</th>
                      <th>Dates</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBookings.map((b) => (
                      <tr key={b.id || `${b.customerName}-${b.itemTitle}`} className="ae-row">
                        <td>{b.customerName || b.customerEmail || '—'}</td>
                        <td>{b.itemTitle || b.listingTitle || '—'}</td>
                        <td>
                          {b.startDate ? new Date(b.startDate).toLocaleDateString() : '—'}
                          {' – '}
                          {b.endDate ? new Date(b.endDate).toLocaleDateString() : '—'}
                        </td>
                        <td>₱{Number(b.totalAmount ?? b.totalPrice ?? 0).toLocaleString()}</td>
                        <td>{b.status || modalStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
