import { useCallback, useEffect, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

export default function Reports() {
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/reports/summary')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load summary report'))
      setSummary(await res.json())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadSummary() }, [loadSummary])

  async function handleExportCsv() {
    setDownloading(true)
    setError('')
    try {
      const res = await apiFetch('/api/admin/reports/summary?format=csv')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to export CSV'))
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `rentify-summary-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="admin-section">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Reports &amp; Export</h1>
          <p className="admin-page-subtitle">System-wide rental summary and CSV export.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="rr-filter-btn" onClick={loadSummary} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button type="button" className="rr-btn-approve" onClick={handleExportCsv} disabled={downloading || loading}>
            <Download size={15} /> {downloading ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {error && <div className="auth-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div className="table-card" style={{ padding: 24, textAlign: 'center', color: 'var(--ink-3)' }}>
          Loading report summary…
        </div>
      ) : summary && (
        <div style={{ display: 'grid', gap: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <div className="table-card" style={{ padding: 20 }}>
              <p style={{ fontSize: 12, color: 'var(--ink-3)' }}>Total Rentals</p>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{summary.totalRentals}</p>
            </div>
            <div className="table-card" style={{ padding: 20 }}>
              <p style={{ fontSize: 12, color: 'var(--ink-3)' }}>Total Revenue</p>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>₱{Number(summary.totalRevenue || 0).toFixed(2)}</p>
            </div>
            <div className="table-card" style={{ padding: 20 }}>
              <p style={{ fontSize: 12, color: 'var(--ink-3)' }}>Average Duration (Days)</p>
              <p style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{summary.averageDurationDays}</p>
            </div>
          </div>

          <div className="table-card">
            <table>
              <thead>
                <tr>
                  <th>Rental Status</th>
                  <th>Count</th>
                </tr>
              </thead>
              <tbody>
                {(summary.byStatus || []).map(row => (
                  <tr key={row.status}>
                    <td style={{ textTransform: 'capitalize' }}>{String(row.status).replace(/_/g, ' ')}</td>
                    <td>{row.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
