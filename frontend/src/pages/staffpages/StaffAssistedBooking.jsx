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
    <section className="page">
      <div style={{ maxWidth: 760, margin: '0 auto', width: '100%' }}>
        <div className="page-title" style={{ justifyContent: 'center', textAlign: 'center', marginBottom: 28 }}>
          <div>
            <h1>Kiosk / Staff-Assisted Booking</h1>
            <p>Inclusive access mode for walk-in customers without personal devices.</p>
          </div>
        </div>

        {error && (
          <div className="auth-error" role="alert" style={{ marginBottom: 20 }}>
            {error}
          </div>
        )}

        <div className="panel" style={{ padding: '32px 36px' }}>
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 20 }}>
            <div>
              <label htmlFor="kiosk-listing" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                <Package size={15} />
                Select Item / Listing
              </label>
              <select
                id="kiosk-listing"
                className="rr-search"
                style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14 }}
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

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              <div>
                <label htmlFor="kiosk-name" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                  Customer Full Name
                </label>
                <input
                  id="kiosk-name"
                  className="rr-search"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14, boxSizing: 'border-box' }}
                  placeholder="Juan Dela Cruz"
                  value={form.customerName}
                  onChange={e => setForm(prev => ({ ...prev, customerName: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label htmlFor="kiosk-email" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                  Customer Email
                </label>
                <input
                  id="kiosk-email"
                  type="email"
                  className="rr-search"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14, boxSizing: 'border-box' }}
                  placeholder="walkin@example.com"
                  value={form.customerEmail}
                  onChange={e => setForm(prev => ({ ...prev, customerEmail: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              <div>
                <label htmlFor="kiosk-phone" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                  Phone Number (Optional)
                </label>
                <input
                  id="kiosk-phone"
                  className="rr-search"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14, boxSizing: 'border-box' }}
                  placeholder="09171234567"
                  value={form.customerPhone}
                  onChange={e => setForm(prev => ({ ...prev, customerPhone: e.target.value }))}
                />
              </div>
              <div>
                <label htmlFor="kiosk-payment" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                  Payment Method
                </label>
                <select
                  id="kiosk-payment"
                  className="rr-search"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14, boxSizing: 'border-box' }}
                  value={form.paymentMethod}
                  onChange={e => setForm(prev => ({ ...prev, paymentMethod: e.target.value }))}
                >
                  <option value="cod">Cash on Pickup / Kiosk</option>
                  <option value="gcash">GCash</option>
                  <option value="maya">Maya</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
              <div>
                <label htmlFor="kiosk-start" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                  <Calendar size={15} />
                  Start Date
                </label>
                <input
                  id="kiosk-start"
                  type="date"
                  className="rr-search"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14, boxSizing: 'border-box' }}
                  value={form.startDate}
                  onChange={e => setForm(prev => ({ ...prev, startDate: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label htmlFor="kiosk-end" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--ink-2)', marginBottom: 8 }}>
                  <Calendar size={15} />
                  End Date
                </label>
                <input
                  id="kiosk-end"
                  type="date"
                  className="rr-search"
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1.5px solid var(--border)', background: 'var(--surface-2)', color: 'var(--ink-1)', fontSize: 14, boxSizing: 'border-box' }}
                  value={form.endDate}
                  onChange={e => setForm(prev => ({ ...prev, endDate: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 6 }}>
              <button
                type="submit"
                className="rr-btn-approve"
                disabled={submitting || loadingListings}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '12px 28px',
                  fontSize: 14,
                  fontWeight: 600,
                  borderRadius: 10,
                  minWidth: 240,
                  cursor: submitting || loadingListings ? 'not-allowed' : 'pointer',
                }}
              >
                <UserPlus size={17} />
                {submitting ? 'Creating Kiosk Booking…' : 'Create Assisted Booking'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {result && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assisted Booking Confirmation"
          onClick={() => setResult(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 1000,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 540,
              background: 'var(--surface)',
              border: '1.5px solid rgba(16, 185, 129, 0.45)',
              borderRadius: 20,
              padding: '32px 36px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5), 0 0 36px rgba(16, 185, 129, 0.18)',
              color: 'var(--ink-1)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 24 }}>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.14)',
                  border: '1.5px solid rgba(16, 185, 129, 0.4)',
                  color: '#10B981',
                  display: 'grid',
                  placeItems: 'center',
                  marginBottom: 14,
                }}
              >
                <CheckCircle2 size={32} />
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px' }}>Assisted Booking Confirmed</h2>
              <p style={{ fontSize: 14, color: 'var(--ink-3)', margin: 0 }}>
                Channel: <strong style={{ color: 'var(--ink-1)' }}>{result.channel || 'Kiosk'}</strong>
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gap: 12,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 14,
                padding: '18px 20px',
                marginBottom: 24,
                fontSize: 15,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--ink-3)' }}>Tracking Reference</span>
                <strong style={{ color: '#38BDF8', fontSize: 16, letterSpacing: '0.03em' }}>{result.trackingNumber}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--ink-3)' }}>Rental ID</span>
                <strong>#{result.rentalId}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                <span style={{ color: 'var(--ink-3)' }}>Total Amount</span>
                <strong style={{ fontSize: 18, color: '#10B981' }}>₱{Number(result.total || 0).toFixed(2)}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setResult(null)}
              style={{
                width: '100%',
                padding: '13px 20px',
                borderRadius: 12,
                border: 'none',
                background: 'var(--accent)',
                color: '#fff',
                fontSize: 15,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Done &amp; Start New Booking
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
