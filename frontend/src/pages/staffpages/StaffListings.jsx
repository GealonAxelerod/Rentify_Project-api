import { useState, useEffect, useCallback } from 'react'
import { apiFetch } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { useApp } from '../../contexts/AppContext'
import { RefreshCw, CheckCircle2, XCircle, Eye, Plus, Pencil } from 'lucide-react'
import '../../pages/customerpages/Rentals.css'

function broadcastListingsSync() {
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel('rentify_listings_sync')
    ch.postMessage({ updatedAt: Date.now() })
    ch.close()
  }
}

function deriveStatus(item) {
  if (item?.status) return String(item.status).toLowerCase()
  if (item?.isActive === false) return 'rejected'
  if (item?.isFeatured) return 'active'
  return 'pending'
}

function statusClass(status) {
  const s = (status || '').toLowerCase()
  if (s === 'active' || s === 'approved') return 'approved'
  if (s === 'rejected') return 'rejected'
  return 'pending'
}

function statusLabel(status) {
  const s = (status || '').toLowerCase()
  if (s === 'active') return 'Active'
  if (s === 'rejected') return 'Rejected'
  if (s === 'approved') return 'Approved'
  return 'Pending'
}

export default function StaffListings() {
  const { refreshItems } = useApp()
  const [rows, setRows]           = useState([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')
  const [search, setSearch]       = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [selected, setSelected]   = useState(null)
  const [updating, setUpdating]   = useState(false)
  const [updateError, setUpdateError] = useState('')
  const [showAddModal, setShowAddModal] = useState(false)
  const [categoriesList, setCategoriesList] = useState([])
  const [addForm, setAddForm]     = useState({ title: '', owner: '', price: '', pricePeriod: '/day', categoryId: '', location: '', type: '', isFeatured: false, isActive: true, features: ['', '', '', ''] })
  const [addImages, setAddImages] = useState([])   // File[] selected by the user
  const [adding, setAdding]       = useState(false)
  const [addError, setAddError]   = useState('')
  const [editingItem, setEditingItem] = useState(null)
  const [editForm, setEditForm]   = useState({ title: '', owner: '', price: '', pricePeriod: '/day', categoryId: '' })
  const [editImages, setEditImages] = useState([])
  const [savingEdit, setSavingEdit] = useState(false)
  const [editError, setEditError] = useState('')

  const fetchCategories = useCallback(async () => {
    try {
      const res = await apiFetch('/api/categories')
      if (!res.ok) return
      const data = await res.json()
      if (Array.isArray(data)) {
        setCategoriesList(data.map(c => ({
          id: c.categoryId ?? c.id,
          name: c.categoryName ?? c.name ?? '',
        })).filter(c => c.id != null && c.name))
      }
    } catch {
      // non-fatal
    }
  }, [])

  const fetchListings = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/staff/listings')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load listings'))
      const items = await res.json()
      if (!Array.isArray(items)) throw new Error('Unexpected response format')
      setRows(items.map(item => ({ ...item, status: deriveStatus(item) })))
    } catch (err) {
      setError(err.message || 'Failed to load listings')
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchListings()
    fetchCategories()
  }, [fetchListings, fetchCategories])

  const filtered = rows.filter(item => {
    const q = search.toLowerCase()
    const matchSearch = !q ||
      (item.title || '').toLowerCase().includes(q) ||
      (item.owner || '').toLowerCase().includes(q) ||
      String(item.id).includes(q)
    const matchStatus = statusFilter === 'All statuses' ||
      statusLabel(item.status) === statusFilter
    return matchSearch && matchStatus
  })

  async function handleApproval(listingId, decision) {
    setUpdating(true)
    setUpdateError('')
    try {
      const res = await apiFetch(`/api/staff/listings/${listingId}/approvals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to update listing'))
      // Optimistically update local state and sync storefront
      const newStatus = decision === 'approved' ? 'active' : 'rejected'
      const isApproved = decision === 'approved'
      setRows(prev => prev.map(r => r.id === listingId ? { ...r, status: newStatus, isActive: isApproved, isFeatured: isApproved } : r))
      setSelected(prev => prev ? { ...prev, status: newStatus, isActive: isApproved, isFeatured: isApproved } : null)
      if (refreshItems) refreshItems()
      broadcastListingsSync()
    } catch (err) {
      setUpdateError(err.message || 'Failed to update listing')
    } finally {
      setUpdating(false)
    }
  }

  async function handleAddListing(e) {
    e.preventDefault()
    if (!addForm.title.trim()) { setAddError('Title is required.'); return }
    if (!addForm.owner.trim()) { setAddError('Owner name is required.'); return }
    setAdding(true)
    setAddError('')
    try {
      // Step 1 — create the listing
      const features = addForm.features.map(f => f.trim()).filter(Boolean)
      const res = await apiFetch('/api/staff/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: addForm.title.trim(),
          owner: addForm.owner.trim(),
          price: addForm.price.trim() || '0',
          pricePeriod: addForm.pricePeriod.trim() || '/day',
          categoryId: addForm.categoryId ? Number(addForm.categoryId) : null,
          location: addForm.location.trim() || null,
          type: addForm.type.trim() || null,
          isFeatured: addForm.isFeatured,
          isActive: addForm.isActive,
          features: features.length ? features : undefined,
        }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to create listing'))
      const created = await res.json()

      // Step 2 — upload images if any were selected
      let firstImageUrl = null
      if (addImages.length > 0) {
        const fd = new FormData()
        addImages.forEach(file => fd.append('files', file))
        const imgRes = await apiFetch(`/api/listings/${created.id}/images`, {
          method: 'POST',
          body: fd,
          // No Content-Type header — let the browser set multipart boundary automatically
        })
        if (imgRes.ok) {
          const uploaded = await imgRes.json()
          if (Array.isArray(uploaded) && uploaded.length > 0) firstImageUrl = uploaded[0].imageUrl
        }
        // Image upload failure is non-fatal — the listing was already created
      }

      const newRow = {
        id: created.id,
        title: created.title,
        owner: created.owner,
        price: created.price,
        pricePeriod: created.pricePeriod,
        categoryId: created.categoryId ?? null,
        categoryName: created.categoryName ?? null,
        isActive: created.isActive ?? true,
        isFeatured: created.isFeatured ?? false,
        status: deriveStatus(created),
        imageUrl: firstImageUrl,
      }
      setRows(prev => [newRow, ...prev])
      if (refreshItems) refreshItems()
      broadcastListingsSync()
      setShowAddModal(false)
      setAddForm({ title: '', owner: '', price: '', pricePeriod: '/day', categoryId: '', location: '', type: '', isFeatured: false, isActive: true, features: ['', '', '', ''] })
      setAddImages([])
    } catch (err) {
      setAddError(err.message || 'Failed to create listing')
    } finally {
      setAdding(false)
    }
  }

  function openEditModal(item) {
    const numericPrice = String(item.price ?? '').replace(/[^\d.]/g, '')
    setEditingItem(item)
    setEditForm({
      title: item.title || '',
      owner: item.owner || '',
      price: numericPrice,
      pricePeriod: item.pricePeriod || '/day',
      categoryId: item.categoryId ? String(item.categoryId) : '',
    })
    setEditImages([])
    setEditError('')
  }

  async function handleEditListing(e) {
    e.preventDefault()
    if (!editingItem) return
    if (!editForm.title.trim()) { setEditError('Title is required.'); return }
    if (!editForm.owner.trim()) { setEditError('Owner name is required.'); return }
    setSavingEdit(true)
    setEditError('')
    try {
      const res = await apiFetch(`/api/staff/listings/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editForm.title.trim(),
          owner: editForm.owner.trim(),
          price: editForm.price.trim() || '0',
          pricePeriod: editForm.pricePeriod.trim() || '/day',
          categoryId: editForm.categoryId ? Number(editForm.categoryId) : null,
        }),
      })
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to update listing'))
      const updated = await res.json()

      let newImageUrl = null
      if (editImages.length > 0) {
        const fd = new FormData()
        editImages.forEach(file => fd.append('files', file))
        const imgRes = await apiFetch(`/api/listings/${editingItem.id}/images`, {
          method: 'POST',
          body: fd,
        })
        if (imgRes.ok) {
          const uploaded = await imgRes.json()
          if (Array.isArray(uploaded) && uploaded.length > 0) {
            newImageUrl = uploaded[0].imageUrl
          }
        }
      }

      setRows(prev => prev.map(r => (
        r.id === editingItem.id
          ? { ...r, ...updated, status: deriveStatus(updated), ...(newImageUrl ? { imageUrl: newImageUrl } : {}) }
          : r
      )))
      if (refreshItems) refreshItems()
      broadcastListingsSync()
      setEditingItem(null)
      setEditImages([])
    } catch (err) {
      setEditError(err.message || 'Failed to update listing')
    } finally {
      setSavingEdit(false)
    }
  }

  return (
    <section className="page">
      <div className="page-title">
        <div>
          <h1>Rental Listings</h1>
          <p>Review and manage items listed for rent.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={fetchListings}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-2)', cursor: 'pointer', fontSize: 13 }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            onClick={() => { setShowAddModal(true); setAddForm({ title: '', owner: '', price: '', pricePeriod: '/day', categoryId: '', location: '', type: '', isFeatured: false, isActive: true, features: ['', '', '', ''] }); setAddImages([]); setAddError('') }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: 'none', background: 'var(--accent, #2563eb)', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}
          >
            <Plus size={14} /> Add Listing
          </button>
        </div>
      </div>

      {/* Add Listing modal */}
      {showAddModal && (
        <div className="rentals-modal-overlay">
          <div className="rentals-review-panel">
            <h2>Add Listing</h2>
            <form onSubmit={handleAddListing}>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Title *</label>
                <input
                  type="text"
                  value={addForm.title}
                  onChange={e => setAddForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Beach Umbrella"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Owner name *</label>
                <input
                  type="text"
                  value={addForm.owner}
                  onChange={e => setAddForm(f => ({ ...f, owner: e.target.value }))}
                  placeholder="e.g. Juan dela Cruz"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Category</label>
                <select
                  value={addForm.categoryId}
                  onChange={e => setAddForm(f => ({ ...f, categoryId: e.target.value }))}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                >
                  <option value="">Auto-detect / Uncategorized</option>
                  {categoriesList.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Daily rate (₱)</label>
                  <input
                    type="number"
                    min="0"
                    value={addForm.price}
                    onChange={e => setAddForm(f => ({ ...f, price: e.target.value }))}
                    placeholder="e.g. 500"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Price period</label>
                  <input
                    type="text"
                    value={addForm.pricePeriod}
                    onChange={e => setAddForm(f => ({ ...f, pricePeriod: e.target.value }))}
                    placeholder="/day"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Location</label>
                  <input
                    type="text"
                    value={addForm.location}
                    onChange={e => setAddForm(f => ({ ...f, location: e.target.value }))}
                    placeholder="e.g. Makati City"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Type</label>
                  <input
                    type="text"
                    value={addForm.type}
                    onChange={e => setAddForm(f => ({ ...f, type: e.target.value }))}
                    placeholder="e.g. seasonal, daily"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 6 }}>Features <span style={{ color: 'var(--ink-4)', fontWeight: 400 }}>(up to 4)</span></label>
                {addForm.features.map((feat, i) => (
                  <input
                    key={i}
                    type="text"
                    value={feat}
                    onChange={e => setAddForm(f => { const next = [...f.features]; next[i] = e.target.value; return { ...f, features: next } })}
                    placeholder={`Feature ${i + 1}`}
                    style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box', marginBottom: 6 }}
                  />
                ))}
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 6 }}>
                  Images <span style={{ color: 'var(--ink-4)', fontWeight: 400 }}>(jpeg, png, webp, gif)</span>
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={e => setAddImages(Array.from(e.target.files || []))}
                  style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', width: '100%' }}
                />
                {addImages.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {addImages.map((file, i) => (
                      <span key={i} style={{ fontSize: 12, background: 'var(--surface-2, #1e293b)', color: 'var(--ink-3)', borderRadius: 4, padding: '2px 8px' }}>
                        {file.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 20, marginBottom: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: 'var(--ink-2)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={addForm.isActive}
                    onChange={e => setAddForm(f => ({ ...f, isActive: e.target.checked }))}
                  />
                  Active
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, color: 'var(--ink-2)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={addForm.isFeatured}
                    onChange={e => setAddForm(f => ({ ...f, isFeatured: e.target.checked }))}
                  />
                  Featured (approve immediately)
                </label>
              </div>
              {addError && <p style={{ color: '#DC2626', fontSize: 13, marginBottom: 10 }}>{addError}</p>}
              <div className="rentals-review-actions">
                <button type="submit" className="rentals-approve-btn" disabled={adding}>
                  <Plus size={14} /> {adding ? 'Creating…' : 'Create Listing'}
                </button>
                <button type="button" className="rentals-close-btn" disabled={adding} onClick={() => setShowAddModal(false)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Listing modal */}
      {editingItem && (
        <div className="rentals-modal-overlay">
          <div className="rentals-review-panel">
            <h2>Edit Listing</h2>
            <form onSubmit={handleEditListing}>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Title *</label>
                <input
                  type="text"
                  value={editForm.title}
                  onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Beach Umbrella"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Owner name *</label>
                <input
                  type="text"
                  value={editForm.owner}
                  onChange={e => setEditForm(f => ({ ...f, owner: e.target.value }))}
                  placeholder="e.g. Juan dela Cruz"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Category</label>
                <select
                  value={editForm.categoryId}
                  onChange={e => setEditForm(f => ({ ...f, categoryId: e.target.value }))}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                >
                  <option value="">Auto-detect / Uncategorized</option>
                  {categoriesList.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Daily rate (₱)</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.price}
                    onChange={e => setEditForm(f => ({ ...f, price: e.target.value }))}
                    placeholder="e.g. 500"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 4 }}>Price period</label>
                  <input
                    type="text"
                    value={editForm.pricePeriod}
                    onChange={e => setEditForm(f => ({ ...f, pricePeriod: e.target.value }))}
                    placeholder="/day"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1.5px solid var(--border)', background: 'var(--surface)', color: 'var(--ink-1)', fontSize: 13, boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', marginBottom: 6 }}>
                  Change Image <span style={{ color: 'var(--ink-4)', fontWeight: 400 }}>(jpeg, png, webp, gif)</span>
                </label>
                {editingItem.imageUrl && (
                  <div style={{ marginBottom: 8 }}>
                    <img
                      src={editingItem.imageUrl}
                      alt={editingItem.title || 'Current listing'}
                      style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }}
                    />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={e => setEditImages(Array.from(e.target.files || []))}
                  style={{ display: 'block', fontSize: 13, color: 'var(--ink-2)', width: '100%' }}
                />
                {editImages.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                    {editImages.map((file, i) => (
                      <span key={i} style={{ fontSize: 12, background: 'var(--surface-2, #1e293b)', color: 'var(--ink-3)', borderRadius: 4, padding: '2px 8px' }}>
                        {file.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {editError && <p style={{ color: '#DC2626', fontSize: 13, marginBottom: 10 }}>{editError}</p>}
              <div className="rentals-review-actions">
                <button type="submit" className="rentals-approve-btn" disabled={savingEdit}>
                  <Pencil size={14} /> {savingEdit ? 'Saving…' : 'Save Changes'}
                </button>
                <button type="button" className="rentals-close-btn" disabled={savingEdit} onClick={() => setEditingItem(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review modal */}
      {selected && (
        <div className="rentals-modal-overlay">
          <div className="rentals-review-panel">
            <h2>Review Listing</h2>
            <p><strong>ID:</strong> {selected.id}</p>
            <p><strong>Item:</strong> {selected.title}</p>
            <p><strong>Category:</strong> {selected.categoryName || 'Uncategorized'}</p>
            <p><strong>Owner:</strong> {selected.owner}</p>
            <p><strong>Price:</strong> {selected.pricePeriod || `₱${selected.price ?? 0}/day`}</p>
            <p><strong>Status:</strong> <span className={`status ${statusClass(selected.status)}`}>{statusLabel(selected.status)}</span></p>

            {selected.imageUrl ? (
              <div className="rentals-review-images">
                <img src={selected.imageUrl} alt={selected.title} className="rentals-review-img" />
              </div>
            ) : (
              <p className="rentals-review-no-images">No images uploaded</p>
            )}

            {updateError && <p style={{ color: '#DC2626', fontSize: 13, marginTop: 8 }}>{updateError}</p>}

            <div className="rentals-review-actions">
              {statusLabel(selected.status) !== 'Active' && (
                <button
                  className="rentals-approve-btn"
                  disabled={updating}
                  onClick={() => handleApproval(selected.id, 'approved')}
                >
                  <CheckCircle2 size={14} /> {updating ? 'Updating…' : 'Approve'}
                </button>
              )}
              {statusLabel(selected.status) !== 'Rejected' && (
                <button
                  className="rentals-reject-btn"
                  disabled={updating}
                  onClick={() => handleApproval(selected.id, 'rejected')}
                >
                  <XCircle size={14} /> {updating ? 'Updating…' : 'Reject'}
                </button>
              )}
              <button className="rentals-close-btn" onClick={() => { setSelected(null); setUpdateError('') }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="panel table-panel">
        <div className="toolbar">
          <input
            type="text"
            placeholder="Search listings..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option>All statuses</option>
            <option>Pending</option>
            <option>Active</option>
            <option>Rejected</option>
          </select>
        </div>

        {error && <div className="auth-error" style={{ margin: '12px 20px' }}>{error}</div>}

        {loading ? (
          <div style={{ padding: 24, color: 'var(--ink-3)', textAlign: 'center' }}>Loading listings…</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Image</th>
                <th>ID</th>
                <th>Item</th>
                <th>Category</th>
                <th>Owner</th>
                <th>Price</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 25, color: 'var(--ink-3)' }}>
                    No listings found.
                  </td>
                </tr>
              ) : filtered.map(item => (
                <tr key={item.id}>
                  <td>
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.title} className="rentals-table-thumb" />
                    ) : (
                      <span className="rentals-table-thumb-placeholder" aria-label="No image">📷</span>
                    )}
                  </td>
                  <td>{item.id}</td>
                  <td>{item.title}</td>
                  <td>{item.categoryName || 'Uncategorized'}</td>
                  <td>{item.owner}</td>
                  <td>{item.pricePeriod || `₱${item.price ?? 0}/day`}</td>
                  <td>
                    <span className={`status ${statusClass(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
                      <button className="textbtn" onClick={() => { setSelected(item); setUpdateError('') }}>
                        <Eye size={13} /> Review
                      </button>
                      <button className="textbtn" onClick={() => openEditModal(item)}>
                        <Pencil size={13} /> Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
