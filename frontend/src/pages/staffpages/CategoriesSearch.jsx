import { useCallback, useEffect, useState } from 'react'
import './CategoriesSearch.css'
import {
  Tag,
  Search,
  Plus,
  Pencil,
  Trash2,
  Package,
} from 'lucide-react'
import { apiFetch, isDemoMode } from '../../lib/api'
import { getApiErrorMessage } from '../../lib/apiErrors'
import { useApp } from '../../contexts/AppContext'

function broadcastCategoriesSync() {
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel('rentify_categories_sync')
    ch.postMessage({ updatedAt: Date.now() })
    ch.close()
  }
}

export default function CategoriesSearch() {
  const { refreshCategories } = useApp()
  const [searchTerm, setSearchTerm] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCategory, setNewCategory] = useState({
    name: '',
    description: '',
    items: 0,
  })
  const [showEditForm, setShowEditForm] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadCategories = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await apiFetch('/api/categories')
      if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to load categories'))
      const rows = await res.json()
      const mapped = (Array.isArray(rows) ? rows : []).map(c => ({
        id: c.categoryId ?? c.id,
        name: c.categoryName ?? c.name ?? '',
        description: c.description ?? '',
        items: Number(c.itemCount ?? c.items ?? 0),
      }))
      setCategories(mapped)
    } catch (err) {
      if (isDemoMode) {
        const saved = localStorage.getItem('rentify_categories')
        setCategories(saved ? JSON.parse(saved) : [
          { id: 1, name: 'Photography', description: 'Cameras and photography equipment', items: 12 },
          { id: 2, name: 'Electronics', description: 'Electronic devices and gadgets', items: 18 },
          { id: 3, name: 'Tools', description: 'Power tools and equipment', items: 9 },
          { id: 4, name: 'Events', description: 'Event supplies and equipment', items: 7 },
          { id: 5, name: 'Outdoor', description: 'Camping and outdoor equipment', items: 14 },
          { id: 6, name: 'Household', description: 'Home and household items', items: 11 },
        ])
      } else {
        setError(err.message || 'Failed to load categories')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCategories()

    const handleFocus = () => loadCategories()
    window.addEventListener('focus', handleFocus)

    let listChannel = null
    if (typeof BroadcastChannel !== 'undefined') {
      listChannel = new BroadcastChannel('rentify_listings_sync')
      listChannel.onmessage = () => loadCategories()
    }

    return () => {
      window.removeEventListener('focus', handleFocus)
      if (listChannel) listChannel.close()
    }
  }, [loadCategories])

  const syncCustomerCategories = () => {
    if (refreshCategories) refreshCategories()
    broadcastCategoriesSync()
  }

  const filteredCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleAddCategory = async (e) => {
    e.preventDefault()
    if (!newCategory.name.trim()) return

    setSaving(true)
    setError('')
    try {
      if (isDemoMode) {
        const category = {
          id: Date.now(),
          name: newCategory.name.trim(),
          description: newCategory.description.trim(),
          items: 0,
        }
        setCategories((prev) => {
          const next = [...prev, category]
          localStorage.setItem('rentify_categories', JSON.stringify(next))
          return next
        })
      } else {
        const res = await apiFetch('/api/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            categoryName: newCategory.name.trim(),
            description: newCategory.description.trim() || null,
          }),
        })
        if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to add category'))
        await loadCategories()
      }

      syncCustomerCategories()
      setNewCategory({ name: '', description: '', items: 0 })
      setShowAddForm(false)
    } catch (err) {
      setError(err.message || 'Failed to add category')
    } finally {
      setSaving(false)
    }
  }

  const handleEditCategory = async (e) => {
    e.preventDefault()
    if (!editingCategory?.name.trim()) return

    setSaving(true)
    setError('')
    try {
      if (isDemoMode) {
        setCategories((prev) => {
          const next = prev.map((category) =>
            category.id === editingCategory.id
              ? { ...category, name: editingCategory.name.trim(), description: editingCategory.description.trim() }
              : category
          )
          localStorage.setItem('rentify_categories', JSON.stringify(next))
          return next
        })
      } else {
        const res = await apiFetch(`/api/categories/${editingCategory.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            categoryId: editingCategory.id,
            categoryName: editingCategory.name.trim(),
            description: editingCategory.description.trim() || null,
          }),
        })
        if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to update category'))
        await loadCategories()
      }

      syncCustomerCategories()
      setEditingCategory(null)
      setShowEditForm(false)
    } catch (err) {
      setError(err.message || 'Failed to update category')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCategory = async (id) => {
    const confirmDelete = window.confirm(
      'Are you sure you want to delete this category?'
    )
    if (!confirmDelete) return

    setError('')
    try {
      if (isDemoMode) {
        setCategories((prev) => {
          const next = prev.filter((category) => category.id !== id)
          localStorage.setItem('rentify_categories', JSON.stringify(next))
          return next
        })
      } else {
        const res = await apiFetch(`/api/categories/${id}`, { method: 'DELETE' })
        if (!res.ok) throw new Error(await getApiErrorMessage(res, 'Failed to delete category'))
        await loadCategories()
      }
      syncCustomerCategories()
    } catch (err) {
      setError(err.message || 'Failed to delete category')
    }
  }
  return (
    <div className="cs-page">
      <div className="cs-header">
        <div>
          <h1>Categories & Search</h1>
          <p>Manage rental categories and organize marketplace listings.</p>
        </div>

        <button
  className="cs-add-btn"
  onClick={() => setShowAddForm(true)}
>
  <Plus size={17} />
  Add Category
</button>
      </div>

      {error && (
        <div className="auth-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="cs-summary">
        <div className="cs-summary-card cs-sc-blue">
          <div className="cs-summary-icon">
            <Tag size={21} />
          </div>
          <div>
            <p>Total Categories</p>
            <h2>{categories.length}</h2>
          </div>
        </div>

        <div className="cs-summary-card cs-sc-green">
          <div className="cs-summary-icon">
            <Package size={21} />
          </div>
          <div>
            <p>Total Listed Items</p>
            <h2>
              {categories.reduce((total, category) => total + category.items, 0)}
            </h2>
          </div>
        </div>
      </div>

        {showAddForm && (
  <div className="cs-modal-overlay">
    <div className="cs-modal">
      <h2>Add New Category</h2>
      <p>Enter the details for your new rental category.</p>

      <form onSubmit={handleAddCategory}>
        <label>Category Name</label>
        <input
          type="text"
          placeholder="Enter category name"
          value={newCategory.name}
          onChange={(e) =>
            setNewCategory({ ...newCategory, name: e.target.value })
          }
          required
        />

        <label>Description</label>
        <textarea
          placeholder="Enter category description"
          value={newCategory.description}
          onChange={(e) =>
            setNewCategory({ ...newCategory, description: e.target.value })
          }
          rows="3"
        />

        <div className="cs-modal-actions">
          <button
            type="button"
            className="cs-cancel-btn"
            onClick={() => setShowAddForm(false)}
          >
            Cancel
          </button>

          <button type="submit" className="cs-add-btn" disabled={saving}>
            {saving ? 'Adding…' : 'Add Category'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
{showEditForm && editingCategory && (
  <div className="cs-modal-overlay">
    <div className="cs-modal">
      <h2>Edit Category</h2>
      <p>Update the details of this rental category.</p>

      <form onSubmit={handleEditCategory}>
        <label>Category Name</label>
        <input
          type="text"
          placeholder="Enter category name"
          value={editingCategory.name}
          onChange={(e) =>
            setEditingCategory({
              ...editingCategory,
              name: e.target.value,
            })
          }
          required
        />

        <label>Description</label>
        <textarea
          placeholder="Enter category description"
          value={editingCategory.description}
          onChange={(e) =>
            setEditingCategory({
              ...editingCategory,
              description: e.target.value,
            })
          }
          rows="3"
        />

        <div className="cs-modal-actions">
          <button
            type="button"
            className="cs-cancel-btn"
            onClick={() => {
              setEditingCategory(null)
              setShowEditForm(false)
            }}
          >
            Cancel
          </button>

          <button type="submit" className="cs-add-btn" disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
      <div className="cs-content">
        <div className="cs-content-header">
          <div>
            <h2>Rental Categories</h2>
            <p>View and manage all available categories.</p>
          </div>
        </div>

        <div className="cs-search">
          <Search size={17} />
          <input
            type="text"
            placeholder="Search category..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="cs-grid">
          {loading ? (
            <div className="cs-empty">Loading categories…</div>
          ) : filteredCategories.length > 0 ? (
            filteredCategories.map((category) => (
              <div className="cs-category-card" key={category.id}>
                <div className="cs-category-top">
                  <div className="cs-category-icon">
                    <Tag size={20} />
                  </div>

                  <div className="cs-actions">
                    <button
                        aria-label="Edit category"
                        onClick={() => {
                            setEditingCategory({ ...category })
                            setShowEditForm(true)
                        }}
                        >
                        <Pencil size={15} />
                        </button>
                    <button
                        aria-label="Delete category"
                        onClick={() => handleDeleteCategory(category.id)}
                        >
                        <Trash2 size={15} />
                        </button>
                  </div>
                </div>

                <h3>{category.name}</h3>
                <p>{category.description}</p>

                <div className="cs-category-footer">
                  <Package size={15} />
                  <span>{category.items} listed items</span>
                </div>
              </div>
            ))
          ) : (
            <div className="cs-empty">
              No categories found.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
