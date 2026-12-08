import { useState, useEffect, useCallback, useMemo } from 'react'
import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp,
  Users,
  Package,
  Wallet,
  Clock,
  Star,
  RefreshCw,
  Download,
  BarChart2,
  ArrowUpRight,
  ArrowDownRight,
  ShoppingBag,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import './AdminAnalytics.css'

// ── Helpers ──────────────────────────────────────────────────
function formatPHP(n) {
  return '₱' + Number(n || 0).toLocaleString()
}

function pct(a, b) {
  if (!b) return '—'
  return ((a / b) * 100).toFixed(1) + '%'
}

function escapeCsv(v) {
  const s = String(v ?? '')
  return s.includes(',') || s.includes('"') || s.includes('\n')
    ? '"' + s.replace(/"/g, '""') + '"'
    : s
}
function buildCsv(headers, rows) {
  return [headers, ...rows].map(r => r.map(escapeCsv).join(',')).join('\n')
}
function downloadCsv(csv, filename) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click()
  document.body.removeChild(a); URL.revokeObjectURL(url)
}

// ── Tiny bar chart ────────────────────────────────────────────
function BarChart({ data, color = '#2563EB', height = 100 }) {
  const max = Math.max(...data.map(d => d.value), 1)
  return (
    <div className="an-bar-chart" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="an-bar-col">
          <div className="an-bar-wrap">
            <div
              className="an-bar-fill"
              style={{ height: `${Math.round((d.value / max) * 100)}%`, background: color }}
              title={`${d.label}: ${d.value}`}
            />
          </div>
          <span className="an-bar-label">{d.label}</span>
        </div>
      ))}
    </div>
  )
}
BarChart.propTypes = {
  data: PropTypes.arrayOf(PropTypes.shape({ label: PropTypes.string, value: PropTypes.number })).isRequired,
  color: PropTypes.string,
  height: PropTypes.number,
}

// ── Donut chart (SVG) ─────────────────────────────────────────
function DonutChart({ slices, size = 120 }) {
  const r = 44
  const cx = size / 2
  const cy = size / 2
  const circumference = 2 * Math.PI * r
  const total = slices.reduce((s, sl) => s + sl.value, 0)
  let offset = 0
  const arcs = slices.map(sl => {
    const frac = total > 0 ? sl.value / total : 0
    const dash = frac * circumference
    const arc = { ...sl, dash, gap: circumference - dash, offset: circumference - offset }
    offset += dash
    return arc
  })
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
      {arcs.map((arc, i) => (
        <circle
          key={i}
          cx={cx} cy={cy} r={r}
          fill="none"
          stroke={arc.color}
          strokeWidth={18}
          strokeDasharray={`${arc.dash} ${arc.gap}`}
          strokeDashoffset={arc.offset}
        />
      ))}
    </svg>
  )
}
DonutChart.propTypes = {
  slices: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.number, color: PropTypes.string })).isRequired,
  size: PropTypes.number,
}

// ── KPI card ──────────────────────────────────────────────────
function KpiCard({ label, value, sub, Icon, accent, trend, trendUp }) {
  return (
    <div className="an-kpi" style={{ '--an-accent': accent }}>
      <div className="an-kpi-top">
        <span className="an-kpi-label">{label}</span>
        <span className="an-kpi-icon"><Icon size={17} /></span>
      </div>
      <div className="an-kpi-value">{value}</div>
      {trend && (
        <div className={`an-kpi-trend ${trendUp ? 'an-up' : 'an-down'}`}>
          {trendUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
          {trend}
        </div>
      )}
      {sub && !trend && <div className="an-kpi-sub">{sub}</div>}
    </div>
  )
}
KpiCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  sub: PropTypes.string,
  Icon: PropTypes.elementType.isRequired,
  accent: PropTypes.string.isRequired,
  trend: PropTypes.string,
  trendUp: PropTypes.bool,
}

// ─── Main Component ───────────────────────────────────────────
export default function AdminAnalytics() {
  const navigate = useNavigate()

  const [stats, setStats]           = useState(null)
  const [monthly, setMonthly]       = useState([])
  const [revCat, setRevCat]         = useState([])
  const [activity, setActivity]     = useState([])
  const [bookings, setBookings]     = useState([])
  const [customers, setCustomers]   = useState([])
  const [reviews, setReviews]       = useState([])
  const [loading, setLoading]       = useState(true)
  const [exportDone, setExportDone] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [sRes, mRes, rRes, aRes, bRes, cRes, rvRes] = await Promise.all([
        apiFetch('/api/admin/overview/stats'),
        apiFetch('/api/admin/overview/monthly-earnings?months=6'),
        apiFetch('/api/admin/overview/revenue-by-category'),
        apiFetch('/api/admin/overview/recent-activity?limit=20'),
        apiFetch('/api/admin/bookings'),
        apiFetch('/api/admin/customers'),
        apiFetch('/api/admin/reviews'),
      ])
      if (sRes.ok)  setStats(await sRes.json())
      if (mRes.ok)  setMonthly(await mRes.json())
      if (rRes.ok)  setRevCat(await rRes.json())
      if (aRes.ok)  setActivity(await aRes.json())
      if (bRes.ok)  setBookings(await bRes.json())
      if (cRes.ok)  setCustomers(await cRes.json())
      if (rvRes.ok) setReviews(await rvRes.json())
    } catch { /* non-fatal */ }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  // ── Computed metrics ──────────────────────────────────────
  const totalBookings   = bookings.length
  const completed       = bookings.filter(b => b.status === 'completed').length
  const cancelled       = bookings.filter(b => b.status === 'cancelled').length
  const active          = bookings.filter(b => ['active', 'under_review', 'ready'].includes(b.status)).length
  const completionRate  = pct(completed, totalBookings)
  const cancellationRate = pct(cancelled, totalBookings)

  const activeCustomers  = customers.filter(c => c.status === 'active').length
  const inactiveCustomers = customers.filter(c => c.status === 'inactive').length

  const avgRating = useMemo(() => {
    const pub = reviews.filter(r => r.status === 'published' || !r.status)
    if (!pub.length) return '—'
    return (pub.reduce((s, r) => s + (r.rating || 0), 0) / pub.length).toFixed(1)
  }, [reviews])

  const flaggedReviews   = reviews.filter(r => r.status === 'flagged').length
  const publishedReviews = reviews.filter(r => r.status === 'published' || !r.status).length

  const totalRevenue    = stats?.totalEarnings ?? 0
  const revenuePerRental = completed > 0 ? Math.round(totalRevenue / completed) : 0

  // Monthly earnings chart data
  const monthlyChart = monthly.map(m => ({ label: m.month?.split(' ')[0] ?? m.month, value: m.revenue }))

  // Revenue by category — donut slices + legend
  const CAT_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#7C3AED', '#F97316', '#06B6D4']
  const totalRevCat = revCat.reduce((s, c) => s + c.revenue, 0)
  const catSlices = revCat.map((c, i) => ({ ...c, color: CAT_COLORS[i % CAT_COLORS.length] }))

  // Activity breakdown by type
  const activityCounts = useMemo(() => {
    const counts = {}
    activity.forEach(a => { counts[a.type] = (counts[a.type] || 0) + 1 })
    return Object.entries(counts).map(([type, count]) => ({ label: type, value: count }))
  }, [activity])

  // Booking status distribution for bar chart
  const bookingStatusChart = useMemo(() => {
    const map = {}
    bookings.forEach(b => {
      const s = b.status ?? 'unknown'
      map[s] = (map[s] || 0) + 1
    })
    return Object.entries(map).map(([label, value]) => ({ label, value }))
  }, [bookings])

  // ── Export ────────────────────────────────────────────────
  function handleExport() {
    const rows = [
      ['Total Earnings', formatPHP(totalRevenue)],
      ['Active Rentals', active],
      ['Total Bookings', totalBookings],
      ['Completed Bookings', completed],
      ['Cancelled Bookings', cancelled],
      ['Completion Rate', completionRate],
      ['Cancellation Rate', cancellationRate],
      ['Total Customers', customers.length],
      ['Active Customers', activeCustomers],
      ['Inactive Customers', inactiveCustomers],
      ['Avg Rating', avgRating],
      ['Published Reviews', publishedReviews],
      ['Flagged Reviews', flaggedReviews],
      ['Revenue per Completed Rental', formatPHP(revenuePerRental)],
      ['Requests per Week', stats?.requestsPerWeek ?? '—'],
      ['Avg Process Time (hrs)', stats?.avgProcessTimeHours ?? '—'],
      ...monthly.map(m => [`Revenue ${m.month}`, m.revenue]),
      ...revCat.map(c => [`Revenue — ${c.category}`, c.revenue]),
    ]
    downloadCsv(buildCsv(['Metric', 'Value'], rows), 'rentify-analytics.csv')
    setExportDone(true)
    setTimeout(() => setExportDone(false), 2200)
  }

  const spin = loading ? '…' : null

  return (
    <div className="an-root">

      {/* ── Header ── */}
      <div className="an-header">
        <div>
          <h1 className="an-title">Reports &amp; Analytics</h1>
          <p className="an-subtitle">Live metrics calculated from your dashboard data.</p>
        </div>
        <div className="an-header-actions">
          <button className="an-btn-ghost" onClick={load} title="Refresh all data">
            <RefreshCw size={15} className={loading ? 'an-spin' : ''} />
            Refresh
          </button>
          <button
            className={`an-btn-ghost${exportDone ? ' an-done' : ''}`}
            onClick={handleExport}
            disabled={loading}
          >
            <Download size={15} />
            {exportDone ? 'Exported ✓' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* ── KPI Row ── */}
      <div className="an-kpi-grid">
        <KpiCard label="Total Earnings"   value={spin ?? formatPHP(totalRevenue)}         Icon={Wallet}     accent="#2563EB" trend={stats ? `${stats.requestsPerWeek}/wk requests` : undefined} trendUp />
        <KpiCard label="Active Rentals"   value={spin ?? `${active}`}                     Icon={Package}    accent="#10B981" sub="active or under review" />
        <KpiCard label="Completion Rate"  value={spin ?? completionRate}                  Icon={TrendingUp}  accent="#7C3AED" trend={spin ?? `${completed} of ${totalBookings}`} trendUp={completed > cancelled} />
        <KpiCard label="Avg Rating"       value={spin ?? avgRating}                       Icon={Star}       accent="#F59E0B" sub={`${publishedReviews} published · ${flaggedReviews} flagged`} />
        <KpiCard label="Customers"        value={spin ?? `${customers.length}`}           Icon={Users}      accent="#06B6D4" sub={`${activeCustomers} active · ${inactiveCustomers} inactive`} />
        <KpiCard label="Rev / Rental"     value={spin ?? formatPHP(revenuePerRental)}     Icon={ShoppingBag} accent="#F97316" sub="per completed booking" />
        <KpiCard label="Avg Process Time" value={spin ?? (stats ? `${stats.avgProcessTimeHours}h` : '—')} Icon={Clock} accent="#10B981" sub="submitted → active" />
        <KpiCard label="Listed Items"     value={spin ?? `${stats?.listedItems ?? '—'}`}  Icon={BarChart2}  accent="#7C3AED" sub="non-rejected listings" />
      </div>

      {/* ── Charts row ── */}
      <div className="an-charts-row">

        {/* Monthly revenue */}
        <div className="an-card an-card-wide">
          <div className="an-card-header">
            <h2 className="an-card-title">Monthly Revenue</h2>
            <span className="an-card-sub">Last 6 months · completed payments</span>
          </div>
          {monthlyChart.length > 0
            ? <BarChart data={monthlyChart} color="#2563EB" height={120} />
            : <div className="an-empty">{loading ? 'Loading…' : 'No revenue data yet.'}</div>
          }
          <div className="an-chart-total">
            Total: <strong>{formatPHP(totalRevenue)}</strong>
          </div>
        </div>

        {/* Revenue by category — donut */}
        <div className="an-card">
          <div className="an-card-header">
            <h2 className="an-card-title">Revenue by Category</h2>
            <span className="an-card-sub">{formatPHP(totalRevCat)} total</span>
          </div>
          {catSlices.length > 0 ? (
            <div className="an-donut-wrap">
              <DonutChart slices={catSlices} size={130} />
              <div className="an-donut-legend">
                {catSlices.map(c => (
                  <div key={c.category} className="an-legend-row">
                    <span className="an-legend-dot" style={{ background: c.color }} />
                    <span className="an-legend-label">{c.category}</span>
                    <span className="an-legend-pct">
                      {totalRevCat > 0 ? Math.round((c.revenue / totalRevCat) * 100) : 0}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="an-empty">{loading ? 'Loading…' : 'No category data yet.'}</div>
          )}
        </div>

        {/* Booking status breakdown */}
        <div className="an-card">
          <div className="an-card-header">
            <h2 className="an-card-title">Booking Status</h2>
            <span className="an-card-sub">{totalBookings} total bookings</span>
          </div>
          {bookingStatusChart.length > 0
            ? <BarChart data={bookingStatusChart} color="#7C3AED" height={120} />
            : <div className="an-empty">{loading ? 'Loading…' : 'No booking data yet.'}</div>
          }
          <div className="an-status-pills">
            <span className="an-pill an-pill-green">{completed} completed</span>
            <span className="an-pill an-pill-orange">{active} active</span>
            <span className="an-pill an-pill-red">{cancelled} cancelled</span>
          </div>
        </div>

      </div>

      {/* ── Detail row ── */}
      <div className="an-detail-row">

        {/* Customer breakdown */}
        <div className="an-card">
          <div className="an-card-header">
            <h2 className="an-card-title">Customer Activity</h2>
            <span className="an-card-sub">{customers.length} registered</span>
          </div>
          <div className="an-stat-list">
            <div className="an-stat-row">
              <span className="an-stat-label">Active accounts</span>
              <span className="an-stat-val an-green">{activeCustomers}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Inactive accounts</span>
              <span className="an-stat-val an-muted">{inactiveCustomers}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Activation rate</span>
              <span className="an-stat-val">{pct(activeCustomers, customers.length)}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Bookings per customer</span>
              <span className="an-stat-val">
                {customers.length > 0 ? (totalBookings / customers.length).toFixed(1) : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Review summary */}
        <div className="an-card">
          <div className="an-card-header">
            <h2 className="an-card-title">Review Summary</h2>
            <span className="an-card-sub">{reviews.length} total reviews</span>
          </div>
          <div className="an-stat-list">
            <div className="an-stat-row">
              <span className="an-stat-label">Average rating</span>
              <span className="an-stat-val an-gold">★ {avgRating}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Published</span>
              <span className="an-stat-val an-green">{publishedReviews}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Flagged</span>
              <span className="an-stat-val an-orange">{flaggedReviews}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Hidden / Removed</span>
              <span className="an-stat-val an-muted">
                {reviews.filter(r => r.status === 'hidden' || r.status === 'removed').length}
              </span>
            </div>
          </div>
        </div>

        {/* Operational metrics */}
        <div className="an-card">
          <div className="an-card-header">
            <h2 className="an-card-title">Operational Metrics</h2>
            <span className="an-card-sub">Derived from live data</span>
          </div>
          <div className="an-stat-list">
            <div className="an-stat-row">
              <span className="an-stat-label">Requests / week</span>
              <span className="an-stat-val">{stats?.requestsPerWeek ?? '—'}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Avg process time</span>
              <span className="an-stat-val">{stats ? `${stats.avgProcessTimeHours}h` : '—'}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Completion rate</span>
              <span className="an-stat-val an-green">{completionRate}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Cancellation rate</span>
              <span className="an-stat-val an-orange">{cancellationRate}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Rev per completed rental</span>
              <span className="an-stat-val">{formatPHP(revenuePerRental)}</span>
            </div>
            <div className="an-stat-row">
              <span className="an-stat-label">Pending requests</span>
              <span className="an-stat-val an-orange">{stats?.pendingRequests ?? '—'}</span>
            </div>
          </div>
        </div>

        {/* Activity type breakdown */}
        {activityCounts.length > 0 && (
          <div className="an-card">
            <div className="an-card-header">
              <h2 className="an-card-title">Recent Activity Mix</h2>
              <span className="an-card-sub">{activity.length} events</span>
            </div>
            <BarChart data={activityCounts} color="#06B6D4" height={100} />
          </div>
        )}

      </div>

      {/* ── Footer ── */}
      <p className="an-footer">
        Rentify · Admin workspace · All figures reflect live database data · UTC+8
      </p>
    </div>
  )
}
