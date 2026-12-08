import { useState, useMemo, useEffect, useCallback } from 'react'
import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  Bell,
  Plus,
  TrendingUp,
  Package,
  Clock,
  Wallet,
  ChevronRight,
  Filter,
  BarChart2,
  CheckCircle2,
  CreditCard,
  ArrowUpRight,
  Camera,
  Wind,
  Navigation,
  Download,
  RefreshCw,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import './AdminOverview.css'

// ─── Helpers ────────────────────────────────────────────────
function formatPHP(n) {
  return '₱' + Number(n).toLocaleString()
}

function today() {
  return new Date().toLocaleDateString('en-PH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

/* ─── CSV Export Helpers ────────────────────────────────────── */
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

/* ─── Analytics Helpers ─────────────────────────────────────── */
function parseDateRange(dateStr) {
  const parts = dateStr.split('–').map((s) => s.trim())
  if (parts.length !== 2) return { start: null, end: null }
  const start = new Date(parts[0])
  const end = new Date(parts[1])
  return { start: isNaN(start.getTime()) ? null : start, end: isNaN(end.getTime()) ? null : end }
}

function computeRequestsPerWeek(requests) {
  if (!requests.length) return 0
  let earliest = null
  let latest = null
  requests.forEach((r) => {
    const { start, end } = parseDateRange(r.date)
    if (start && (!earliest || start < earliest)) earliest = start
    if (end && (!latest || end > latest)) latest = end
  })
  if (!earliest || !latest) return Math.round(requests.length / 4)
  const diffWeeks = Math.max(1, (latest - earliest) / (7 * 24 * 60 * 60 * 1000))
  return Math.round((requests.length / diffWeeks) * 10) / 10
}

function computeAvgProcessingTime(requests) {
  const pending = requests.filter((r) => r.status === 'pending' || r.status === 'submitted' || r.status === 'under_review')
  const processed = requests.filter((r) => r.status !== 'pending' && r.status !== 'submitted' && r.status !== 'under_review')
  if (!processed.length && !pending.length) return '—'
  function parseTimeAgo(ta) {
    const m = ta.match(/(\d+)\s*([mhd])/)
    if (!m) return 60
    const val = parseInt(m[1], 10)
    const unit = m[2]
    if (unit === 'm') return val
    if (unit === 'h') return val * 60
    if (unit === 'd') return val * 60 * 24
    return 60
  }
  const pendingMins = pending.reduce((sum, r) => sum + parseTimeAgo(r.timeAgo || '1h'), 0)
  const processedMins = processed.length * 120
  const totalMins = pendingMins + processedMins
  const totalCount = pending.length + processed.length
  const avgMins = Math.round(totalMins / totalCount)
  if (avgMins < 60) return `${avgMins} min`
  const hrs = Math.floor(avgMins / 60)
  const mins = avgMins % 60
  return mins ? `${hrs}h ${mins}m` : `${hrs}h`
}

function BarChart({ data }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <div className="ov-bar-chart">
      {data.map((d) => (
        <div key={d.label} className="ov-bar-col">
          <div className="ov-bar-wrap">
            <div
              className="ov-bar-fill"
              style={{ height: `${Math.round((d.value / max) * 100)}%` }}
              title={formatPHP(d.value)}
            />
          </div>
          <span className="ov-bar-label">{d.label}</span>
        </div>
      ))}
    </div>
  )
}

BarChart.propTypes = {
  data: PropTypes.arrayOf(PropTypes.shape({
    label: PropTypes.string,
    value: PropTypes.number,
  })).isRequired,
}

function ListingIcon({ type, color }) {
  const style = { color }
  if (type === 'drone') return <Wind size={16} style={style} />
  if (type === 'outdoor') return <Navigation size={16} style={style} />
  return <Camera size={16} style={style} />
}

ListingIcon.propTypes = {
  type: PropTypes.string.isRequired,
  color: PropTypes.string,
}

function MiniBarChart({ color, heights }) {
  return (
    <div className="ov-mini-chart" aria-hidden="true">
      {heights.map((h, i) => (
        <div
          key={i}
          className="ov-mini-bar"
          style={{
            height: `${h}%`,
            background: color,
            opacity: i === heights.length - 1 ? 1 : 0.35 + (i / heights.length) * 0.55,
          }}
        />
      ))}
    </div>
  )
}

MiniBarChart.propTypes = {
  color: PropTypes.string.isRequired,
  heights: PropTypes.arrayOf(PropTypes.number).isRequired,
}

// ─── Main Component ─────────────────────────────────────────
export default function AdminOverview() {
  const navigate = useNavigate()

  // ── API state ──────────────────────────────────────────────
  const [stats, setStats] = useState(null)
  const [recentActivity, setRecentActivity] = useState([])
  const [revenueByCategory, setRevenueByCategory] = useState([])
  const [monthlyEarnings, setMonthlyEarnings] = useState([])
  const [listings, setListings] = useState([])
  const [statsLoading, setStatsLoading] = useState(true)

  // ── UI state ───────────────────────────────────────────────
  const [listingTab, setListingTab] = useState('all')
  const [earningsRange, setEarningsRange] = useState('7days')
  const [searchQuery, setSearchQuery] = useState('')
  const [listingSearch, setListingSearch] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [exportDone, setExportDone] = useState(false)

  // ── Fetch all dashboard data in parallel ───────────────────
  const loadDashboard = useCallback(async () => {
    setStatsLoading(true)
    try {
      const [statsRes, activityRes, revCatRes, monthlyRes, listingsRes] = await Promise.all([
        apiFetch('/api/admin/overview/stats'),
        apiFetch('/api/admin/overview/recent-activity?limit=8'),
        apiFetch('/api/admin/overview/revenue-by-category'),
        apiFetch('/api/admin/overview/monthly-earnings?months=6'),
        apiFetch('/api/admin/items'),
      ])
      if (statsRes.ok) setStats(await statsRes.json())
      if (activityRes.ok) setRecentActivity(await activityRes.json())
      if (revCatRes.ok) setRevenueByCategory(await revCatRes.json())
      if (monthlyRes.ok) setMonthlyEarnings(await monthlyRes.json())
      if (listingsRes.ok) setListings(await listingsRes.json())
    } catch {
      /* non-fatal — individual sections show empty state */
    } finally {
      setStatsLoading(false)
    }
  }, [])

  useEffect(() => { loadDashboard() }, [loadDashboard])

  // ── Derived values ─────────────────────────────────────────
  const totalListings = listings.length
  const activeListings = listings.filter(l => l.isActive && l.isFeatured).length
  const pendingListings = listings.filter(l => l.isActive && !l.isFeatured).length

  const filteredListings = useMemo(() => {
    return listings.filter(l => {
      const statusOk = listingTab === 'all'
        || (listingTab === 'active'  && l.isActive && l.isFeatured)
        || (listingTab === 'pending' && l.isActive && !l.isFeatured)
        || (listingTab === 'paused'  && !l.isActive)
      const q = listingSearch.toLowerCase().trim()
      const globalQ = searchQuery.toLowerCase().trim()
      const matchLocal  = !q       || (l.title ?? '').toLowerCase().includes(q)
      const matchGlobal = !globalQ || (l.title ?? '').toLowerCase().includes(globalQ)
      return statusOk && matchLocal && matchGlobal
    })
  }, [listings, listingTab, listingSearch, searchQuery])

  // Build earnings chart data from monthly earnings per range
  const earningsChartData = useMemo(() => {
    if (!monthlyEarnings.length) return []
    if (earningsRange === '7days') {
      const last = monthlyEarnings[monthlyEarnings.length - 1]
      return last ? [{ label: last.month, value: last.revenue }] : []
    }
    if (earningsRange === '30days') return monthlyEarnings.slice(-2).map(m => ({ label: m.month, value: m.revenue }))
    return monthlyEarnings.slice(-3).map(m => ({ label: m.month, value: m.revenue }))
  }, [monthlyEarnings, earningsRange])

  const categoryRows = useMemo(() => {
    const totalRev = revenueByCategory.reduce((s, c) => s + c.revenue, 0)
    const colors = ['#2563EB', '#10B981', '#F59E0B', '#7C3AED', '#F97316']
    return revenueByCategory.map((c, i) => ({
      label: c.category,
      pct: totalRev > 0 ? Math.round((c.revenue / totalRev) * 100) : 0,
      color: colors[i % colors.length],
    }))
  }, [revenueByCategory])

  const handleExport = () => {
    const csv = buildCsv(
      ['Type', 'Description', 'Timestamp'],
      recentActivity.map(a => [a.type, a.description, a.timestamp])
    )
    downloadCsv(csv, 'rentify-overview-activity.csv')
    setExportDone(true)
    setTimeout(() => setExportDone(false), 2200)
  }

  // ── Stat helpers ───────────────────────────────────────────
  const avgProcessDisplay = stats
    ? stats.avgProcessTimeHours < 1
      ? `${stats.avgProcessTimeHours * 60} min`
      : `${stats.avgProcessTimeHours}h`
    : '—'

  return (
    <div className="ov-root">
      {/* ── Header ── */}
      <div className="ov-header">
        <div className="ov-header-left">
          <h1 className="ov-title">Marketplace Overview</h1>
          <p className="ov-subtitle">Monitor rentals, inventory and customer demand.</p>
        </div>
        <div className="ov-header-right">
          <div className="ov-search-wrap">
            <Search size={15} className="ov-search-icon" />
            <input
              className="ov-search"
              placeholder="Search items…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="ov-notif-wrap">
            <button
              className="ov-notif-btn"
              onClick={() => setNotifOpen((p) => !p)}
              aria-label="Notifications"
            >
              <Bell size={18} />
              {recentActivity.length > 0 && <span className="ov-notif-dot" />}
            </button>
            {notifOpen && (
              <div className="ov-notif-dropdown">
                <p className="ov-notif-heading">Recent activity</p>
                {recentActivity.slice(0, 3).map((a) => (
                  <div key={a.id} className="ov-notif-item">
                    <div>
                      <p className="ov-notif-item-title">{a.type}</p>
                      <p className="ov-notif-item-desc">{a.description}</p>
                    </div>
                  </div>
                ))}
                <button
                  className="ov-notif-view-all"
                  onClick={() => { setNotifOpen(false); navigate('/admin/notifications') }}
                >
                  View all notifications
                </button>
              </div>
            )}
          </div>
          <span className="ov-date">{today()}</span>
          <button className="ov-add-btn" onClick={() => navigate('/admin/items')}>
            <Plus size={16} />
            Add Item
          </button>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      <div className="ov-stats">

        {/* Card 1 — Total Earnings */}
        <div className="ov-stat-card ov-stat-blue">
          <div className="ov-stat-body">
            <div className="ov-stat-top">
              <span className="ov-stat-label">Total Earnings</span>
              <span className="ov-stat-icon ov-icon-blue"><Wallet size={18} /></span>
            </div>
            <div className="ov-stat-value">
              {statsLoading ? '—' : formatPHP(stats?.totalEarnings ?? 0)}
            </div>
            <div className="ov-stat-change positive">
              <TrendingUp size={13} />
              From completed payments
            </div>
          </div>
          <div className="ov-stat-chart-col">
            <MiniBarChart color="#2563EB" heights={[40, 55, 35, 70, 60, 85, 75]} />
          </div>
        </div>

        {/* Card 2 — Active Rentals */}
        <div className="ov-stat-card ov-stat-green">
          <div className="ov-stat-body">
            <div className="ov-stat-top">
              <span className="ov-stat-label">Active Rentals</span>
              <span className="ov-stat-icon ov-icon-green"><Package size={18} /></span>
            </div>
            <div className="ov-stat-value">
              {statsLoading ? '—' : `${stats?.activeRentals ?? 0} Items`}
            </div>
            <div className="ov-stat-change green">
              <ArrowUpRight size={13} />
              Active or under review
            </div>
          </div>
          <div className="ov-stat-chart-col">
            <MiniBarChart color="#10B981" heights={[50, 40, 65, 45, 70, 55, 80]} />
          </div>
        </div>

        {/* Card 3 — Listed Items */}
        <div className="ov-stat-card ov-stat-violet">
          <div className="ov-stat-body">
            <div className="ov-stat-top">
              <span className="ov-stat-label">Listed Items</span>
              <span className="ov-stat-icon ov-icon-violet"><BarChart2 size={18} /></span>
            </div>
            <div className="ov-stat-value">
              {statsLoading ? '—' : `${stats?.listedItems ?? totalListings} Listings`}
            </div>
            <div className="ov-stat-change violet">
              {activeListings} active · {pendingListings} pending
            </div>
          </div>
          <div className="ov-stat-chart-col">
            <MiniBarChart color="#7C3AED" heights={[60, 45, 75, 55, 65, 50, 70]} />
          </div>
        </div>

        {/* Card 4 — Pending Requests */}
        <div className="ov-stat-card ov-stat-orange">
          <div className="ov-stat-body">
            <div className="ov-stat-top">
              <span className="ov-stat-label">Pending Requests</span>
              <span className="ov-stat-icon ov-icon-orange"><Clock size={18} /></span>
            </div>
            <div className="ov-stat-value">
              {statsLoading ? '—' : `${stats?.pendingRequests ?? 0} Requests`}
            </div>
            <div className="ov-stat-change warning">
              <Clock size={13} />
              Awaiting review
            </div>
          </div>
          <div className="ov-stat-chart-col">
            <MiniBarChart color="#F97316" heights={[35, 60, 45, 80, 55, 70, 65]} />
          </div>
        </div>

        {/* Card 5 — Requests per Week */}
        <div className="ov-stat-card ov-stat-blue">
          <div className="ov-stat-body">
            <div className="ov-stat-top">
              <span className="ov-stat-label">Requests / Week</span>
              <span className="ov-stat-icon ov-icon-blue"><TrendingUp size={18} /></span>
            </div>
            <div className="ov-stat-value">
              {statsLoading ? '—' : (stats?.requestsPerWeek ?? 0)}
            </div>
            <div className="ov-stat-change muted">Last 4 weeks average</div>
          </div>
        </div>

        {/* Card 6 — Avg Process Time */}
        <div className="ov-stat-card ov-stat-green">
          <div className="ov-stat-body">
            <div className="ov-stat-top">
              <span className="ov-stat-label">Avg Process Time</span>
              <span className="ov-stat-icon ov-icon-green"><Clock size={18} /></span>
            </div>
            <div className="ov-stat-value">
              {statsLoading ? '—' : avgProcessDisplay}
            </div>
            <div className="ov-stat-change muted">Submitted → active</div>
          </div>
        </div>

      </div>

      {/* ── Export Control ── */}
      <div className="ov-export-row">
        <div className="ov-export-label">
          <Download size={16} />
          Export data
        </div>
        <div className="ov-export-controls">
          <button className="ov-export-btn" onClick={handleExport} disabled={exportDone}>
            {exportDone ? 'Downloaded ✓' : 'Download Activity CSV'}
          </button>
        </div>
      </div>

      {/* ── Mid Row: Listings + Earnings ── */}
      <div className="ov-mid-grid">
        {/* Listings */}
        <div className="ov-card ov-listings-card">
          <div className="ov-card-header">
            <h2 className="ov-card-title">Listings</h2>
            <button className="ov-manage-link" onClick={() => navigate('/admin/items')}>
              Manage
            </button>
          </div>
          <div className="ov-tabs">
            {['all', 'active', 'paused', 'pending'].map((t) => (
              <button
                key={t}
                className={`ov-tab ${listingTab === t ? 'active' : ''}`}
                onClick={() => setListingTab(t)}
              >
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          <div className="ov-listing-search-wrap">
            <Search size={13} className="ov-listing-search-icon" />
            <input
              className="ov-listing-search"
              placeholder="Search listings…"
              value={listingSearch}
              onChange={(e) => setListingSearch(e.target.value)}
            />
            <button className="ov-listing-filter-btn" aria-label="Filter listings">
              <Filter size={14} />
            </button>
          </div>
          <div className="ov-listings-list">
            {filteredListings.length === 0 ? (
              <div className="ov-empty-state">
                <Package size={32} color="#D1D5DB" />
                <p>{statsLoading ? 'Loading…' : 'No listings found'}</p>
              </div>
            ) : (
              filteredListings.slice(0, 8).map((listing) => {
                const statusLabel = listing.isActive && listing.isFeatured ? 'active'
                  : listing.isActive ? 'pending' : 'paused'
                return (
                  <div key={listing.id} className="ov-listing-item">
                    <div className="ov-listing-thumb" style={{ background: '#2563EB20' }}>
                      <Camera size={16} color="#2563EB" />
                    </div>
                    <div className="ov-listing-info">
                      <p className="ov-listing-name">{listing.title}</p>
                      <p className="ov-listing-price">₱{listing.price}/day</p>
                    </div>
                    <span className={`ov-listing-status ov-ls-${statusLabel}`}>
                      {statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}
                    </span>
                  </div>
                )
              })
            )}
          </div>
          <button className="ov-add-listing-btn" onClick={() => navigate('/admin/items')}>
            <Plus size={15} />
            Add new item
          </button>
        </div>

        {/* Earnings chart */}
        <div className="ov-card ov-earnings-card">
          <div className="ov-card-header">
            <div>
              <h2 className="ov-card-title">Earnings &amp; Performance</h2>
              <p className="ov-card-subtitle">Monthly revenue from completed payments</p>
            </div>
            <div className="ov-earnings-total">
              <span className="ov-earnings-value">{formatPHP(stats?.totalEarnings ?? 0)}</span>
              <span className="ov-earnings-label">Total earnings</span>
            </div>
          </div>

          <div className="ov-range-tabs">
            {[['7days', '7 days'], ['30days', '30 days'], ['90days', '90 days']].map(([v, l]) => (
              <button
                key={v}
                className={`ov-range-tab ${earningsRange === v ? 'active' : ''}`}
                onClick={() => setEarningsRange(v)}
              >
                {l}
              </button>
            ))}
          </div>

          {earningsChartData.length > 0
            ? <BarChart data={earningsChartData} />
            : <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                {statsLoading ? 'Loading…' : 'No revenue data yet.'}
              </div>
          }

          {categoryRows.length > 0 && (
            <div className="ov-category-row">
              <p className="ov-category-heading">Revenue by category</p>
              <div className="ov-categories">
                {categoryRows.map((c) => (
                  <div key={c.label} className="ov-cat-item">
                    <div className="ov-cat-label-row">
                      <span className="ov-cat-dot" style={{ background: c.color }} />
                      <span className="ov-cat-label">{c.label}</span>
                      <span className="ov-cat-pct">{c.pct}%</span>
                    </div>
                    <div className="ov-cat-bar">
                      <div className="ov-cat-bar-fill" style={{ width: `${c.pct}%`, background: c.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button className="ov-view-all-link" onClick={() => navigate('/admin/earnings')}>
            View full earnings page
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* ── Bottom Row: Recent Activity ── */}
      <div className="ov-bottom-grid">
        <div className="ov-card ov-activity-card" style={{ gridColumn: '1 / -1' }}>
          <div className="ov-card-header">
            <h2 className="ov-card-title">Recent Activity</h2>
            <button className="ov-icon-btn" onClick={loadDashboard} aria-label="Refresh activity">
              <RefreshCw size={18} />
            </button>
          </div>

          <div className="ov-activity-list">
            {recentActivity.length === 0 ? (
              <div className="ov-empty-state" style={{ padding: '24px 0' }}>
                <CheckCircle2 size={32} color="#D1D5DB" />
                <p>{statsLoading ? 'Loading…' : 'No recent activity'}</p>
              </div>
            ) : recentActivity.map((a) => (
              <div key={a.id} className="ov-activity-item">
                <span className="ov-activity-icon" style={{ background: '#2563EB15' }}>
                  <CreditCard size={16} color="#2563EB" />
                </span>
                <div className="ov-activity-info">
                  <p className="ov-activity-title">{a.type}</p>
                  <p className="ov-activity-desc">{a.description}</p>
                </div>
                <span className="ov-activity-time">
                  {new Date(a.timestamp).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                </span>
              </div>
            ))}
          </div>

          <button className="ov-view-all-link" onClick={() => navigate('/admin/notifications')}>
            View all activity
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}
