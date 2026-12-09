import { mockItems } from '../data/mockData.js'
import { resolveApiConfig } from './apiConfig.js'

const appConfig = resolveApiConfig()
export const API_BASE_URL = appConfig.apiBaseUrl
// Demo mode is a browser feature (the mock answers with sample data and
// localStorage). In non-browser environments (node test runner, SSR) the
// real fetch path has no network to reach, so it falls back to the mock.
export const isDemoMode = appConfig.demoMode || typeof window === 'undefined'

const demoUsersKey = 'rentify_demo_users'
const demoRentalReviewsKey = 'rentify_demo_rental_reviews'
const demoRefundRequestsKey = 'rentify_demo_refund_requests'
const jsonResponse = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
})

function readStoredArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

// Exported so other demo modules (staffApplications, staffMessages) can
// share one implementation instead of duplicating it.
export { readStoredArray }

// Upserts a user into the shared demo customer registry. Skips if the
// email already exists so sign-in forms always recognise the address.
export function upsertDemoUser({ name, email }) {
  const normalizedEmail = (email || '').trim().toLowerCase()
  if (!normalizedEmail) return
  const users = readStoredArray(demoUsersKey)
  if (users.some(u => u.email === normalizedEmail)) return
  const user = {
    id: Date.now(),
    name: (name || '').trim(),
    email: normalizedEmail,
    location: 'San Francisco, CA',
    avatar: (name || '').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase(),
  }
  try {
    localStorage.setItem(demoUsersKey, JSON.stringify([...users, user]))
  } catch { /* storage unavailable */ }
}

function getDemoUser(email) {
  const normalizedEmail = email.trim().toLowerCase()
  return readStoredArray(demoUsersKey).find(user => user.email === normalizedEmail)
}

// ── Demo staff registry ───────────────────────────────────────────────────
// Staff accounts are created and approved by an admin on the backend, and
// sign in through /api/auth/staff-login with email + password + staff code.
// Demo mode mirrors that with a local registry, seeded with one account.
const demoStaffKey = 'rentify_demo_staff'
const seededStaffRecord = { email: 'staff@rentify.com', code: 'STAFF-0001' }

function readStoredStaff() {
  try {
    const saved = JSON.parse(localStorage.getItem(demoStaffKey) || 'null')
    if (Array.isArray(saved)) return saved
  } catch { /* fall through to seed */ }
  try {
    localStorage.setItem(demoStaffKey, JSON.stringify([seededStaffRecord]))
  } catch { /* storage unavailable */ }
  return [seededStaffRecord]
}

export function getDemoStaffUser(email) {
  const normalizedEmail = (email || '').trim().toLowerCase()
  if (!normalizedEmail) return null
  return readStoredStaff().find(staff => staff.email === normalizedEmail) || null
}

const staffCodeAlphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

// Issues a staff account (email + unique 8-character code) in the local
// registry. Codes drop ambiguous characters (I, L, O, 0, 1) so they read
// cleanly in the code-delivery artifact — same format as admin approvals.
export function createDemoStaffAccount({ name, email }) {
  const normalizedEmail = (email || '').trim().toLowerCase()
  if (!normalizedEmail) throw new Error('Email is required to create a staff account.')
  const staff = readStoredStaff()
  let code = ''
  do {
    code = Array.from({ length: 8 }, () => staffCodeAlphabet[
      Math.floor(Math.random() * staffCodeAlphabet.length)
    ]).join('')
  } while (staff.some(record => String(record.code || '').toUpperCase() === code))
  const record = { email: normalizedEmail, code, name: (name || '').trim() }
  const index = staff.findIndex(existing => existing.email === normalizedEmail)
  if (index >= 0) staff[index] = record
  else staff.push(record)
  try {
    localStorage.setItem(demoStaffKey, JSON.stringify(staff))
  } catch { /* storage unavailable */ }
  return record
}

function getRecommendations(message) {
  const terms = message.toLowerCase().match(/[a-z0-9]+/g) || []
  const stopWords = new Set(['a', 'an', 'and', 'for', 'i', 'in', 'is', 'it', 'looking', 'need', 'of', 'or', 'rent', 'the', 'to', 'want', 'with'])
  const keywords = terms.filter(term => !stopWords.has(term))
  const budget = message.match(/(?:under|below|less than)\s*\$?(\d+)/i)
  const maxPrice = budget ? Number(budget[1]) : null
  const matches = mockItems
    .map(item => {
      const searchable = `${item.title} ${item.category} ${item.description}`.toLowerCase()
      return { item, score: keywords.reduce((total, term) => total + Number(searchable.includes(term)), 0) }
    })
    .filter(({ item, score }) => score > 0 && (maxPrice === null || item.price <= maxPrice))
    .sort((a, b) => b.score - a.score || Number(b.item.featured) - Number(a.item.featured))
    .slice(0, 3)
  const items = (matches.length ? matches.map(match => match.item) : mockItems
    .filter(item => maxPrice === null || item.price <= maxPrice)
    .sort((a, b) => Number(b.featured) - Number(a.featured))
    .slice(0, 3))

  return {
    reply: matches.length
      ? 'Here are a few listings that may fit what you need.'
      : 'I could not find an exact match, but these popular rentals may help.',
    items,
    external: false,
  }
}

async function mockApiFetch(url, options = {}) {
  const requestUrl = new URL(url, window.location.origin)
  const method = (options.method || 'GET').toUpperCase()
  let body = {}
  if (options.body) {
    try {
      body = JSON.parse(options.body)
    } catch {
      return jsonResponse({ error: 'Request body must be valid JSON' }, 400)
    }
  }

  if (requestUrl.pathname === '/api/items' && method === 'GET') {
    return jsonResponse(mockItems)
  }

  if (requestUrl.pathname === '/api/auth/register' && method === 'POST') {
    const name = (typeof body.fullName === 'string' ? body.fullName.trim() : '') || (typeof body.name === 'string' ? body.name.trim() : '')
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email || typeof body.password !== 'string' || !body.password) {
      return jsonResponse({ error: 'Email and password are required' }, 400)
    }
    if (getDemoUser(email)) {
      return jsonResponse({ error: 'An account with this email already exists' }, 409)
    }
    const user = {
      id: Date.now(),
      name,
      email,
      location: 'San Francisco, CA',
      avatar: name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase(),
    }
    localStorage.setItem(demoUsersKey, JSON.stringify([...readStoredArray(demoUsersKey), user]))
    return jsonResponse({ user }, 201)
  }

  if (requestUrl.pathname === '/api/auth/login' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    // Demo login accepts any password — no password check in demo mode.

    // Accept ANY credentials in demo mode — staff accounts are the exception:
    // they must sign in through /api/auth/staff-login with their staff code,
    // mirroring the real backend rejecting admin/staff on customer login.
    if (!email) {
      return jsonResponse({ error: 'Email is required' }, 400)
    }
    if (getDemoStaffUser(email)) {
      return jsonResponse({
        error: 'This email belongs to an approved staff account. Use the staff sign-in with your staff code.',
        staffAccount: true,
      }, 403)
    }

    const user = getDemoUser(email) || {
      id: Date.now(),
      name: email.split('@')[0].replace(/[._-]+/g, ' '),
      email,
      location: 'San Francisco, CA',
      avatar: email.slice(0, 2).toUpperCase(),
    }
    return jsonResponse({ user })
  }

  if (requestUrl.pathname === '/api/auth/staff-login' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const staffCode = typeof body.staffCode === 'string' ? body.staffCode.trim() : ''
    const staff = getDemoStaffUser(email)
    if (!staff) {
      return jsonResponse({ error: 'Invalid email or password' }, 400)
    }
    if (!password || staff.code.toUpperCase() !== staffCode.toUpperCase()) {
      return jsonResponse({ error: 'Invalid staff code.' }, 400)
    }
    const user = {
      id: Date.now(),
      name: staff.name || 'Rentify Staff',
      email: staff.email,
      role: 'Staff',
      location: 'San Francisco, CA',
      avatar: staff.email.slice(0, 2).toUpperCase(),
    }
    return jsonResponse({ user, staff: true })
  }

  if (requestUrl.pathname === '/api/auth/admin-login' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email) {
      return jsonResponse({ error: 'Email is required' }, 400)
    }
    return jsonResponse({
      Admin: {
        id: Date.now(),
        name: email.split('@')[0].replace(/[._-]+/g, ' '),
        email,
        role: 'admin',
      }
    })
  }

  if (requestUrl.pathname === '/api/auth/forgot-password' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    if (!email) return jsonResponse({ message: 'Email is required' }, 400)
    return jsonResponse({ message: 'If that email exists, a reset code has been sent.' })
  }

  if (requestUrl.pathname === '/api/auth/verify-reset-code' && method === 'POST') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const code = typeof body.code === 'string' ? body.code.trim() : ''
    if (!email || !/^\d{6}$/.test(code)) {
      return jsonResponse({ message: 'Invalid or expired code.' }, 400)
    }
    // Demo mode never emails an OTP, so accept any 6-digit code and carry
    // the pair through the session so the reset step can complete.
    return jsonResponse({ message: 'Code verified. Proceed to reset your password.' })
  }

  if (requestUrl.pathname === '/api/auth/reset-password' && method === 'POST') {
    const { code, newPassword, confirmPassword } = body
    if (typeof code !== 'string' || code.length !== 6 ||
      typeof newPassword !== 'string' || newPassword.length < 6 ||
      newPassword !== confirmPassword) {
      return jsonResponse({ message: 'Invalid or expired code.' }, 400)
    }
    return jsonResponse({ message: 'Demo mode: the reset flow was previewed; no password was changed.' })
  }

  if (requestUrl.pathname === '/api/assistant/recommendations' && method === 'POST') {
    const message = typeof body.message === 'string' ? body.message.trim() : ''
    if (!message) return jsonResponse({ error: 'Tell us what you are looking to rent' }, 400)
    return jsonResponse(getRecommendations(message))
  }

  if (requestUrl.pathname === '/api/rentals' && method === 'POST') {
    // Same shape the real API returns: each booking carries a unique
    // tracking number (RT-<date>-<8 hex>) the receipt's QR code encodes.
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
    const rentals = (Array.isArray(body.items) ? body.items : []).map((item, index) => ({
      id: Date.now() + index,
      itemId: item.itemId,
      startDate: item.startDate,
      endDate: item.endDate,
      status: 'submitted',
      paymentMethod: body.paymentMethod,
      total: 0,
      trackingNumber: `RT-${day}-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
    }))
    return jsonResponse({ rentals }, 201)
  }

  if (requestUrl.pathname === '/api/rentals/reviews' && method === 'GET') {
    const customerId = requestUrl.searchParams.get('customerId')
    if (!customerId) return jsonResponse({ error: 'Customer ID is required' }, 400)
    return jsonResponse(readStoredArray(demoRentalReviewsKey)
      .filter(review => String(review.customerId) === customerId))
  }

  if (requestUrl.pathname === '/api/rentals/reviews' && method === 'POST') {
    const { rentalId, customerId, rating } = body
    const message = typeof body.message === 'string' ? body.message.trim() : ''
    if (
      rentalId === undefined || rentalId === null ||
      customerId === undefined || customerId === null ||
      !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      message.length > 500
    ) {
      return jsonResponse({ error: 'A rental, customer, valid rating, and message up to 500 characters are required' }, 400)
    }

    const reviews = readStoredArray(demoRentalReviewsKey)
    if (reviews.some(review =>
      String(review.rentalId) === String(rentalId) &&
      String(review.customerId) === String(customerId)
    )) {
      return jsonResponse({ error: 'A review has already been submitted for this rental' }, 409)
    }

    const review = {
      id: `RV-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      rentalId,
      customerId,
      rating,
      message,
      submittedAt: new Date().toISOString(),
    }
    localStorage.setItem(demoRentalReviewsKey, JSON.stringify([...reviews, review]))
    return jsonResponse(review, 201)
  }

  if (requestUrl.pathname === '/api/rentals/refund-requests' && method === 'GET') {
    const customerId = requestUrl.searchParams.get('customerId')
    if (!customerId) return jsonResponse({ error: 'Customer ID is required' }, 400)
    return jsonResponse(readStoredArray(demoRefundRequestsKey)
      .filter(request => String(request.customerId) === customerId))
  }

  if (requestUrl.pathname === '/api/rentals/refund-requests' && method === 'POST') {
    const { rentalId, customerId, productName } = body
    const amount = Number(body.amount)
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : ''
    const hasValidId = value => (typeof value === 'string' || typeof value === 'number') && String(value).trim() !== ''
    if (
      !hasValidId(rentalId) ||
      !hasValidId(customerId) ||
      typeof productName !== 'string' || !productName.trim() || productName.trim().length > 200 ||
      body.amount === undefined || body.amount === null || body.amount === '' || !Number.isFinite(amount) || amount < 0 ||
      !reason || reason.length > 160 ||
      !phoneNumber || phoneNumber.length > 32
    ) {
      return jsonResponse({ error: 'A rental, customer, product, valid amount, reason, and phone number are required' }, 400)
    }

    const requests = readStoredArray(demoRefundRequestsKey)
    if (requests.some(request =>
      String(request.rentalId) === String(rentalId) &&
      String(request.customerId) === String(customerId) &&
      request.status === 'pending'
    )) {
      return jsonResponse({ error: 'A refund request is already pending for this rental' }, 409)
    }

    const refundRequest = {
      id: `RF-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      rentalId,
      customerId,
      customerName: typeof body.customerName === 'string' ? body.customerName.trim() : '',
      customerEmail: typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '',
      productName: productName.trim(),
      amount,
      reason,
      phoneNumber,
      status: 'pending',
      createdAt: new Date().toISOString(),
    }
    localStorage.setItem(demoRefundRequestsKey, JSON.stringify([...requests, refundRequest]))
    return jsonResponse(refundRequest, 201)
  }

  if (requestUrl.pathname === '/api/admin/refund-requests' && method === 'GET') {
    return jsonResponse(readStoredArray(demoRefundRequestsKey))
  }

  const refundStatusMatch = requestUrl.pathname.match(/^\/api\/admin\/refund-requests\/([^/]+)\/status$/)
  if (refundStatusMatch && method === 'PATCH') {
    if (body.status !== 'approved' && body.status !== 'rejected') {
      return jsonResponse({ error: 'Refund requests can only be approved or rejected' }, 400)
    }
    const refundRequestId = decodeURIComponent(refundStatusMatch[1])
    const requests = readStoredArray(demoRefundRequestsKey)
    const index = requests.findIndex(request => String(request.id) === refundRequestId)
    if (index < 0) return jsonResponse({ error: 'Refund request not found' }, 404)
    if (requests[index].status !== 'pending') {
      return jsonResponse({ error: 'This refund request has already been reviewed' }, 409)
    }

    const updatedRequest = {
      ...requests[index],
      status: body.status,
      reviewedAt: new Date().toISOString(),
    }
    requests[index] = updatedRequest
    localStorage.setItem(demoRefundRequestsKey, JSON.stringify(requests))
    return jsonResponse(updatedRequest)
  }

  if (requestUrl.pathname === '/api/admin/overview/stats' && method === 'GET') {
    return jsonResponse({
      totalEarnings: 42350,
      activeRentals: 3,
      listedItems: 8,
      pendingRequests: 2,
      requestsPerWeek: 4,
      avgProcessTimeHours: 2,
    })
  }

  if (requestUrl.pathname === '/api/admin/overview/recent-activity' && method === 'GET') {
    return jsonResponse([
      { id: 1, type: 'booking',  description: 'New rental request: Canon EOS R5 by Dana Cruz',      timestamp: new Date(Date.now() - 3600000).toISOString() },
      { id: 2, type: 'payment',  description: 'Payment received: ₱135 for Canon EOS R5',            timestamp: new Date(Date.now() - 7200000).toISOString() },
      { id: 3, type: 'review',   description: 'New review: 5/5 stars for PlayStation 5',            timestamp: new Date(Date.now() - 86400000).toISOString() },
    ])
  }

  if (requestUrl.pathname === '/api/admin/overview/revenue-by-category' && method === 'GET') {
    return jsonResponse([
      { category: 'Cameras',   revenue: 25410 },
      { category: 'Gaming',    revenue: 10588 },
      { category: 'Tools',     revenue: 4352  },
    ])
  }

  if (requestUrl.pathname === '/api/admin/overview/monthly-earnings' && method === 'GET') {
    const now = new Date()
    return jsonResponse([
      { month: new Date(now.getFullYear(), now.getMonth() - 5, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 5200 },
      { month: new Date(now.getFullYear(), now.getMonth() - 4, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 7800 },
      { month: new Date(now.getFullYear(), now.getMonth() - 3, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 6400 },
      { month: new Date(now.getFullYear(), now.getMonth() - 2, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 9100 },
      { month: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 8350 },
      { month: new Date(now.getFullYear(), now.getMonth(),     1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 5500 },
    ])
  }

  if (requestUrl.pathname === '/api/admin/earnings' && method === 'GET') {
    const now = new Date()
    return jsonResponse({
      totalEarnings: 42350,
      activeRentals: 3,
      completedRentals: 14,
      cancelledRentals: 2,
      revenueByCategory: [
        { category: 'Cameras', revenue: 25410 },
        { category: 'Gaming',  revenue: 10588 },
        { category: 'Tools',   revenue: 4352  },
        { category: 'Drones',  revenue: 2000  },
      ],
      monthlyEarnings: [
        { month: new Date(now.getFullYear(), now.getMonth() - 5, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 5200 },
        { month: new Date(now.getFullYear(), now.getMonth() - 4, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 7800 },
        { month: new Date(now.getFullYear(), now.getMonth() - 3, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 6400 },
        { month: new Date(now.getFullYear(), now.getMonth() - 2, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 9100 },
        { month: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 8350 },
        { month: new Date(now.getFullYear(), now.getMonth(),     1).toLocaleString('en', { month: 'short', year: 'numeric' }), revenue: 5500 },
      ],
    })
  }

  if (requestUrl.pathname === '/api/admin/notifications' && method === 'GET') {
    return jsonResponse([
      {
        notificationId: 1,
        message: 'New rental request RQ-2052 submitted by Mia Reyes.',
        readAt: null,
        createdAt: new Date(Date.now() - 1800000).toISOString(),
        notificationType: { typeName: 'request', description: 'New rental request' },
      },
      {
        notificationId: 2,
        message: 'Review RV-106 by Luis Tan has been flagged for moderation.',
        readAt: null,
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        notificationType: { typeName: 'flagged', description: 'Review flagged' },
      },
      {
        notificationId: 3,
        message: 'Payout PO-3101 for ₱12,450 reconciled successfully.',
        readAt: new Date(Date.now() - 172800000).toISOString(),
        createdAt: new Date(Date.now() - 172800000).toISOString(),
        notificationType: { typeName: 'payout', description: 'Payout reconciled' },
      },
    ])
  }


  if (requestUrl.pathname === '/api/admin/bookings' && method === 'GET') {
    return jsonResponse([
      { id: 101, renterName: 'Dana Cruz', itemTitle: 'Canon EOS R5 Camera', startDate: '2026-12-05', endDate: '2026-12-08', status: 'active', paymentMethod: 'gcash', total: 135 },
      { id: 102, renterName: 'Miguel Santos', itemTitle: 'PlayStation 5 Console', startDate: '2026-12-06', endDate: '2026-12-10', status: 'submitted', paymentMethod: 'cod', total: 100 },
      { id: 103, renterName: 'Ana Reyes', itemTitle: 'DeWalt Drill Set', startDate: '2026-11-20', endDate: '2026-11-23', status: 'completed', paymentMethod: 'paymaya', total: 45 },
    ])
  }

  if (/^\/api\/admin\/bookings\/\d+\/status$/.test(requestUrl.pathname) && method === 'PATCH') {
    const id = Number(requestUrl.pathname.split('/')[4])
    return jsonResponse({ id, renterName: 'Dana Cruz', itemTitle: 'Canon EOS R5 Camera', startDate: '2026-12-05', endDate: '2026-12-08', status: body.status || 'submitted', paymentMethod: 'gcash', total: 135 })
  }

  // ── Staff workspace endpoints (mirrors admin, accessible to Staff role) ──
  const DEMO_BOOKINGS = [
    { id: 101, renterName: 'Dana Cruz', renterEmail: 'dana@example.com', itemTitle: 'Canon EOS R5 Camera', startDate: '2026-12-05', endDate: '2026-12-08', status: 'active', paymentMethod: 'gcash', total: 135 },
    { id: 102, renterName: 'Miguel Santos', renterEmail: 'miguel@example.com', itemTitle: 'PlayStation 5 Console', startDate: '2026-12-06', endDate: '2026-12-10', status: 'submitted', paymentMethod: 'cod', total: 100 },
    { id: 103, renterName: 'Ana Reyes', renterEmail: 'ana@example.com', itemTitle: 'DeWalt Drill Set', startDate: '2026-11-20', endDate: '2026-11-23', status: 'completed', paymentMethod: 'paymaya', total: 45 },
  ]

  if (requestUrl.pathname === '/api/staff/bookings' && method === 'GET') {
    return jsonResponse(DEMO_BOOKINGS)
  }

  if (/^\/api\/staff\/bookings\/\d+\/status$/.test(requestUrl.pathname) && method === 'PATCH') {
    const id = Number(requestUrl.pathname.split('/')[4])
    const booking = DEMO_BOOKINGS.find(b => b.id === id) || DEMO_BOOKINGS[0]
    return jsonResponse({ ...booking, id, status: body.status || 'submitted' })
  }

  if (requestUrl.pathname === '/api/staff/listings' && method === 'GET') {
    return jsonResponse(mockItems.map(item => ({
      id: item.id,
      title: item.title,
      owner: item.owner || 'Sample Owner',
      pricePeriod: `₱${item.price || 0}/day`,
      status: item.available !== false ? 'active' : 'pending',
      imageUrl: Array.isArray(item.images) && item.images.length > 0 ? item.images[0] : (item.image || ''),
    })))
  }

  if (/^\/api\/staff\/listings\/\d+\/approvals$/.test(requestUrl.pathname) && method === 'POST') {
    const id = Number(requestUrl.pathname.split('/')[4])
    return jsonResponse({ listingId: id, decision: body.decision || 'approved', reviewedAt: new Date().toISOString() }, 201)
  }

  if (requestUrl.pathname === '/api/admin/customers' && method === 'GET') {
    return jsonResponse([
      { id: 1, name: 'Dana Cruz', email: 'dana@example.com', status: 'active', createdAt: '2026-11-10T08:00:00Z' },
      { id: 2, name: 'Miguel Santos', email: 'miguel@example.com', status: 'active', createdAt: '2026-11-18T08:00:00Z' },
      { id: 3, name: 'Ana Reyes', email: 'ana@example.com', status: 'inactive', createdAt: '2026-10-22T08:00:00Z' },
    ])
  }

  if (/^\/api\/admin\/customers\/\d+\/status$/.test(requestUrl.pathname) && method === 'PATCH') {
    const id = Number(requestUrl.pathname.split('/')[4])
    return jsonResponse({ id, name: 'Dana Cruz', email: 'dana@example.com', status: body.status || 'active', createdAt: '2026-11-10T08:00:00Z' })
  }

  if (requestUrl.pathname === '/api/auth/csrf' && method === 'GET') {
    return jsonResponse({ token: 'frontend-only' })
  }

  if (requestUrl.pathname === '/api/auth/logout' && method === 'POST') {
    return jsonResponse({ message: 'Logged out.' })
  }

  if (requestUrl.pathname === '/api/admin/reviews' && method === 'GET') {
    return jsonResponse([
      { reviewId: 1, customerName: 'Dana Cruz',   customerEmail: 'dana@example.com',   itemTitle: 'Canon EOS R5 Camera',   rating: 5, status: 'published', createdAt: '2026-11-24T10:00:00Z', message: 'Amazing camera, super helpful owner.' },
      { reviewId: 2, customerName: 'Miguel Santos', customerEmail: 'miguel@example.com', itemTitle: 'PlayStation 5 Console', rating: 4, status: 'published', createdAt: '2026-11-25T14:00:00Z', message: 'Great condition, fast pickup.' },
      { reviewId: 3, customerName: 'Ana Reyes',   customerEmail: 'ana@example.com',    itemTitle: 'DeWalt Drill Set',      rating: 2, status: 'flagged',   createdAt: '2026-11-26T09:00:00Z', message: 'Item was not clean.' },
    ])
  }

  const reviewStatusMatch = requestUrl.pathname.match(/^\/api\/admin\/reviews\/(\d+)\/status$/)
  if (reviewStatusMatch && method === 'PATCH') {
    const id = Number(reviewStatusMatch[1])
    return jsonResponse({ reviewId: id, status: body.status || 'published' })
  }


  if (requestUrl.pathname === '/api/admin/items' && method === 'GET') {
    return jsonResponse(mockItems.map(item => ({
      ...item,
      isActive: item.available !== false,
      isFeatured: item.featured === true,
      imageUrl: Array.isArray(item.images) && item.images.length > 0 ? item.images[0] : (item.image || ''),
    })))
  }

  if (requestUrl.pathname === '/api/admin/items' && method === 'POST') {
    const item = {
      id: Date.now(),
      title: body.title || 'New Listing',
      owner: body.owner || 'Sample Owner',
      price: body.price || '0',
      pricePeriod: body.pricePeriod || '/day',
      isFeatured: false,
      isActive: true,
      features: Array.isArray(body.features) && body.features.length > 0 ? body.features.slice(0, 4) : undefined,
    }
    return jsonResponse(item, 201)
  }

  if (requestUrl.pathname === '/api/messages' && method === 'GET') {
    return jsonResponse({
      conversations: [{
        id: 1,
        otherParticipantName: 'Rentify Owner',
        lastMessage: 'Thanks! The item is available.',
        unreadCount: 0,
        ownerOnline: true,
      }],
    })
  }

  if (requestUrl.pathname === '/api/messages/conversations' && method === 'POST') {
    return jsonResponse({ id: 1 })
  }

  if (/^\/api\/messages\/\d+$/.test(requestUrl.pathname)) {
    const conversationId = Number(requestUrl.pathname.split('/').pop())
    if (method === 'GET') {
      return jsonResponse({
        conversation: { id: conversationId, otherParticipantName: 'Rentify Owner', ownerOnline: true },
        messages: [
          { id: 1, sender: 'owner', text: 'Hello! How can I help?', createdAt: new Date().toISOString() },
          { id: 2, sender: 'customer', text: 'Is this item available?', createdAt: new Date().toISOString() },
          { id: 3, sender: 'owner', text: 'Thanks! The item is available.', createdAt: new Date().toISOString() },
        ],
      })
    }
    if (method === 'POST') {
      return jsonResponse({ ok: true })
    }
  }

  const listingImgMatch = requestUrl.pathname.match(/^\/api\/listings\/(\d+)\/images$/)
  if (listingImgMatch && method === 'POST') {
    return jsonResponse({
      imageId: Date.now(),
      listingId: Number(listingImgMatch[1]),
      imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400&h=300&fit=crop',
      uploadedAt: new Date().toISOString(),
    }, 201)
  }

  return jsonResponse({ error: 'This action is not available in frontend demo mode.' }, 501)
}

function getAuthHeader() {
  if (typeof window === 'undefined') return {}
  const expiry = localStorage.getItem('rentify_token_expiry') || sessionStorage.getItem('rentify_token_expiry')
  if (expiry && new Date(expiry) <= new Date()) return {}
  const token = localStorage.getItem('rentify_access_token') || sessionStorage.getItem('rentify_access_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function apiFetch(url, options = {}) {
  if (isDemoMode) {
    return mockApiFetch(url, options)
  }

  const endpoint = API_BASE_URL ? new URL(url, API_BASE_URL).toString() : url
  const headers = {
    ...getAuthHeader(),
    ...(options.headers || {}),
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
  })

  // Clear a revoked/expired session automatically
  if (response.status === 401 && typeof window !== 'undefined') {
    const isPublicAuthRoute = ['/api/auth/login', '/api/auth/staff-login', '/api/auth/admin-login', '/api/auth/register'].includes(url)
    if (!isPublicAuthRoute) {
      localStorage.removeItem('rentify_user')
      sessionStorage.removeItem('rentify_user')
      localStorage.removeItem('rentify_access_token')
      sessionStorage.removeItem('rentify_access_token')
      localStorage.removeItem('rentify_token_expiry')
      sessionStorage.removeItem('rentify_token_expiry')
      window.dispatchEvent(new CustomEvent('rentify:unauthorized'))
    }
  }

  return response
}
