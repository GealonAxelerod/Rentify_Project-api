import { useEffect, useState } from 'react'
import { UserPlus, CheckCircle2, Calendar, Package } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'

export default function StaffAssistedBooking() {
  const [listings, setListings] = useState([])
  const [loadingListings, setLoadingListings] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  const [form, setForm] = useState({
    listingId: '',
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    startDate: '',
    endDate: '',
    paymentMethod: 'cod',
  })

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await apiFetch('/api/listings')
        if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load listings'))
        const data = await res.json()
        if (!cancelled) {
          const active = (Array.isArray(data) ? data : []).filter(
            l => ['active', 'approved'].includes((l.status || '').toLowerCase())
          )
          setListings(active)
          if (active.length > 0) {
            setForm(prev => ({ ...prev, listingId: String(active[0].listingId ?? active[0].id) }))
          }
        }
      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setLoadingListings(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setResult(null)
    setSubmitting(true)
    try {
      const res = await apiFetch('/api/staff/assisted-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: Number(form.listingId),
          customerName: form.customerName.trim(),
          customerEmail: form.customerEmail.trim(),
          customerPhone: form.customerPhone.trim() || null,
          startDate: form.startDate,
          endDate: form.endDate,
          paymentMethod: form.paymentMethod,
        }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Could not create assisted booking'))
      const created = await res.json()
      setResult(created)
      setForm(prev => ({
        ...prev,
        customerName: '',
        customerEmail: '',
        customerPhone: '',
        startDate: '',
        endDate: '',
      }))
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="admin-section">
      <div className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Kiosk / Staff-Assisted Booking</h1>
          <p className="admin-page-subtitle">
            Inclusive access mode for walk-in customers without personal devices.
          </p>
        </div>
      </div>

      {error && (
        <div className="auth-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {result && (
        <div
          role="status"
          style={{
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            borderRadius: 12,
            padding: 16,
            marginBottom: 20,
            color: '#065F46',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 6 }}>
            <CheckCircle2 size={18} /> Assisted Booking Created (Channel: {result.channel})
          </div>
          <p style={{ fontSize: 13 }}>
            Tracking Reference: <strong>{result.trackingNumber}</strong> · Rental #{result.rentalId} · Total: ₱{Number(result.total).toFixed(2)}
          </p>
        </div>
      )}

      <div className="table-card" style={{ padding: 24, maxWidth: 680 }}>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          <div>
            <label htmlFor="kiosk-listing" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
              <Package size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Select Item / Listing
            </label>
            <select
              id="kiosk-listing"
              className="rr-search"
              style={{ width: '100%', paddingLeft: 12 }}
              value={form.listingId}
              onChange={e => setForm(prev => ({ ...prev, listingId: e.target.value }))}
              disabled={loadingListings}
              required
            >
              {listings.map(l => {
                const id = l.listingId ?? l.id
                return (
                  <option key={id} value={id}>
                    {l.title} — ₱{Number(l.dailyRate ?? l.price ?? 0).toFixed(0)}/day
                  </option>
                )
              })}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor="kiosk-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Customer Full Name
              </label>
              <input
                id="kiosk-name"
                className="rr-search"
                style={{ width: '100%', paddingLeft: 12 }}
                placeholder="Juan Dela Cruz"
                value={form.customerName}
                onChange={e => setForm(prev => ({ ...prev, customerName: e.target.value }))}
                required
              />
            </div>
            <div>
              <label htmlFor="kiosk-email" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Customer Email
              </label>
              <input
                id="kiosk-email"
                type="email"
                className="rr-search"
                style={{ width: '100%', paddingLeft: 12 }}
                placeholder="walkin@example.com"
                value={form.customerEmail}
                onChange={e => setForm(prev => ({ ...prev, customerEmail: e.target.value }))}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor="kiosk-phone" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Phone Number (Optional)
              </label>
              <input
                id="kiosk-phone"
                className="rr-search"
                style={{ width: '100%', paddingLeft: 12 }}
                placeholder="09171234567"
                value={form.customerPhone}
                onChange={e => setForm(prev => ({ ...prev, customerPhone: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="kiosk-payment" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                Payment Method
              </label>
              <select
                id="kiosk-payment"
                className="rr-search"
                style={{ width: '100%', paddingLeft: 12 }}
                value={form.paymentMethod}
                onChange={e => setForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
              >
                <option value="cod">Cash on Pickup / Kiosk</option>
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor="kiosk-start" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                <Calendar size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Start Date
              </label>
              <input
                id="kiosk-start"
                type="date"
                className="rr-search"
                style={{ width: '100%', paddingLeft: 12 }}
                value={form.startDate}
                onChange={e => setForm(prev => ({ ...prev, startDate: e.target.value }))}
                required
              />
            </div>
            <div>
              <label htmlFor="kiosk-end" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                <Calendar size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                End Date
              </label>
              <input
                id="kiosk-end"
                type="date"
                className="rr-search"
                style={{ width: '100%', paddingLeft: 12 }}
                value={form.endDate}
                onChange={e => setForm(prev => ({ ...prev, endDate: e.target.value }))}
                required
              />
            </div>
          </div>

          <button type="submit" className="rr-btn-approve" disabled={submitting || loadingListings} style={{ justifySelf: 'start', padding: '10px 18px' }}>
            <UserPlus size={16} />
            {submitting ? 'Creating Kiosk Booking…' : 'Create Assisted Booking'}
          </button>
        </form>
      </div>
    </section>
  )
}
