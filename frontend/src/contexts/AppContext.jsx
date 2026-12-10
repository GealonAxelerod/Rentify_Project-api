import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { categories as builtInCategories, mockItems, mockNotifications, mockRentals } from '../data/mockData';
import { apiFetch, isDemoMode, readStoredArray } from '../lib/api';
import { getApiErrorMessage } from '../lib/apiErrors';

const AppContext = createContext();

const getStoredUser = () => localStorage.getItem('rentify_user') || sessionStorage.getItem('rentify_user');
const getStoredToken = () => localStorage.getItem('rentify_access_token') || sessionStorage.getItem('rentify_access_token');

// Corrupt or partial storage must never white-screen the app — fall back to a signed-out state.
const parseStoredUser = (saved) => {
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

// Decode the role claim from the stored JWT without a network call.
// The JWT payload is base64url-encoded JSON — no signature verification needed
// here since the backend will reject the token if it's tampered with anyway.
const getRoleFromToken = () => {
  try {
    const token = getStoredToken();
    if (!token) return null;
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role || payload?.login_type || null;
  } catch {
    return null;
  }
};

// Returns true when the stored JWT is present and not yet expired.
// A missing or unparseable expiry is treated as expired so the user is
// asked to sign in again rather than sending a token the backend will reject.
const isTokenValid = () => {
  const expiry = localStorage.getItem('rentify_token_expiry') || sessionStorage.getItem('rentify_token_expiry');
  if (!expiry) return false;
  return new Date(expiry) > new Date();
};

const clearAuthStorage = () => {
  localStorage.removeItem('rentify_user');
  sessionStorage.removeItem('rentify_user');
  localStorage.removeItem('rentify_access_token');
  sessionStorage.removeItem('rentify_access_token');
  localStorage.removeItem('rentify_token_expiry');
  sessionStorage.removeItem('rentify_token_expiry');
};

const readLoginLog = () => {
  try {
    const saved = localStorage.getItem('rentify_login_log');
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

const writeLoginLog = (log) => {
  try {
    localStorage.setItem('rentify_login_log', JSON.stringify(log));
  } catch {
    // ignore write errors
  }
};

const upsertLoginLog = (email, field, value) => {
  const log = readLoginLog();
  const idx = log.findIndex(e => e.email === email);
  if (idx >= 0) {
    log[idx][field] = value;
  } else {
    log.push({ email, [field]: value });
  }
  writeLoginLog(log);
};

const readStoredFavorites = () => {
  if (!isDemoMode) return new Set();
  const saved = readStoredArray('rentify_demo_favorites');
  return new Set(Array.isArray(saved) ? saved : []);
};
const readStoredRentals = () => {
  if (!isDemoMode) return [];
  return readStoredArray('rentify_demo_rentals');
};
const readStoredRentalUpdates = () => {
  if (!isDemoMode) return {};
  try {
    const saved = JSON.parse(localStorage.getItem('rentify_demo_rental_updates') || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
};
const readStoredCart = () => readStoredArray('rentify_cart');

// Two-letter avatar initials, mirroring how the auth user builds its avatar.
const toInitials = (name) =>
  (name || '').split(' ').filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('');

// Clean inline placeholder so a listing with no uploaded photos renders a
// neutral panel instead of a broken <img>. The backend only adds real
// /uploads URLs after the owner uploads images for that listing.
const PLACEHOLDER_IMAGE = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">'
  + '<rect width="640" height="420" fill="#d9d6cd"/>'
  + '<circle cx="240" cy="150" r="44" fill="#b8b4a8"/>'
  + '<path d="M60 380 L230 220 L330 320 L420 240 L580 380 Z" fill="#a9a599"/>'
  + '</svg>'
);

// The backend serializes storefront rows with its own field names
// (listingId / dailyRate / category / owner / images / rating / reviewCount /
// reviewList ...). The storefront pages read the frontend shape
// (id / price / image / category / rating / reviews / reviewList ...). This
// turns one backend row into that shape. Rows already in the frontend shape
// (demo/mock data, or anything without a `listingId`) pass through untouched.
const normalizeListing = (row) => {
  if (!row || typeof row !== 'object') return null;
  if (row.listingId === undefined && row.id !== undefined) return row; // already normalized

  // The backend ships image URLs as plain strings; the old raw-entity shape
  // used {imageUrl} objects — accept both.
  const images = Array.isArray(row.images) && row.images.length
    ? row.images.map(img => (img && img.imageUrl ? img.imageUrl : img)).filter(Boolean)
    : [];
  const owner = row.owner || {};
  // displayName is computed on the backend (customer first+last, then @handle,
  // then email) so a staff/admin owner never shows up as a bare email.
  const ownerName = owner.displayName || owner.userName || owner.email || '';
  const status = (row.status || '').toLowerCase();
  const isRented = Boolean(row.isRented);
  // Real backend statuses that mean "open for rental". Everything else (pending
  // etc., or currently rented items) is flagged unavailable/rented so the storefront reflects it.
  const available = (status === 'active' || status === 'approved') && !isRented;
  const categoryName = row.category?.categoryName;
  // Contract: `reviews` stays a NUMBER (ItemCard prints it in "4.9 (28)");
  // the individual entries ride along as `reviewList` for the detail page.
  const reviewCount = Number(row.reviewCount) || 0;
  const reviewList = Array.isArray(row.reviewList) ? row.reviewList : [];

  return {
    id: row.listingId,
    title: row.title || 'Untitled listing',
    // Lowercased so it matches the storefront filter keys (real category names).
    category: categoryName ? String(categoryName).trim().toLowerCase() : '',
    price: Number(row.dailyRate) || 0,
    pricePeriod: 'day',
    image: images[0] || row.imageUrl || PLACEHOLDER_IMAGE,
    images,
    owner: ownerName,
    ownerAvatar: toInitials(ownerName) || undefined,
    // PUBLISHED-review stats computed on the backend; null until the first
    // review clears, so the card shows 0 (0) — then real numbers.
    rating: row.rating != null ? Number(row.rating) : 0,
    reviews: reviewCount,
    reviewList: reviewList.map(entry => ({
      author: entry.author || 'Renter',
      date: entry.date
        ? new Date(entry.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '',
      rating: Number(entry.rating) || 0,
      text: entry.text || '',
    })),
    description: row.description || '',
    location: row.location || '',
    type: row.type || '',
    features: Array.isArray(row.features) ? row.features : [],
    available,
    isRented,
    status: row.status,
    createdAt: row.createdAt,
  };
};

export function AppProvider({ children }) {
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(getStoredUser()) && isTokenValid());
  const [user, setUser] = useState(() => {
    if (!isTokenValid()) return null;
    const stored = parseStoredUser(getStoredUser());
    if (!stored) return null;
    // Patch in role/loginType from the JWT if the stored object is missing it
    // (sessions saved before this field was added).
    if (!stored.role || !stored.loginType) {
      const tokenRole = getRoleFromToken();
      if (tokenRole) {
        return { ...stored, role: stored.role || tokenRole, loginType: stored.loginType || tokenRole };
      }
    }
    return stored;
  });
  const [favorites, setFavorites] = useState(readStoredFavorites);
  const [rentals, setRentals] = useState(() => [
    ...(isDemoMode
      ? [...Object.values(mockRentals).flat(), ...readStoredRentals()].map(rental => ({
        ...rental,
        ...(readStoredRentalUpdates()[String(rental.id)] || {}),
      }))
      : []),
  ]);
  const [notifications, setNotifications] = useState(isDemoMode ? mockNotifications : []);
  const [items, setItems] = useState(isDemoMode ? mockItems : []);
  // Storefront filter chips. Starts as the built-in keys; when the backend has
  // real category names they take over so a filter can never drift from the
  // data it's matching against (item.category is the lowercased name).
  const [categories, setCategories] = useState(builtInCategories);
  const [cart, setCart] = useState(readStoredCart);
  const [theme, setTheme] = useState(() => {
    const stored = localStorage.getItem('rentify_theme');
    if (stored === 'dark' || stored === 'light') return stored;
    // Match the pre-paint script in index.html: respect OS preference until the user picks one.
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  });

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuthStorage();
      setUser(null);
      setIsLoggedIn(false);
    };
    window.addEventListener('rentify:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('rentify:unauthorized', handleUnauthorized);
  }, []);

  // Fetch the logged-in customer's rentals from the real backend.
  // Skipped in demo mode (rentals come from mockRentals + localStorage).
  // Re-runs whenever the user id changes (login / logout).
  const refreshRentals = useCallback(() => {
    if (isDemoMode || !user?.id) return;
    // Only customers have rentals; staff/admin have no rental records.
    if (user.role && user.role !== 'User') return;

    apiFetch('/api/rentals/my')
      .then(async response => {
        if (!response.ok) return; // silent — empty list is fine
        const rows = await response.json();
        if (!Array.isArray(rows)) return;
        setRentals(rows);
      })
      .catch(() => { /* network error — keep whatever is already in state */ });
  }, [user?.id, user?.role]);

  useEffect(() => {
    refreshRentals();
  }, [refreshRentals]);

  // Fetch the logged-in user's in-app notifications from the real backend.
  useEffect(() => {
    if (isDemoMode || !user?.id) return;
    apiFetch('/api/notifications')
      .then(async response => {
        if (!response.ok) return;
        const rows = await response.json();
        if (!Array.isArray(rows)) return;
        setNotifications(rows.map(n => ({
          id: n.notificationId ?? n.id,
          type: n.notificationType?.typeName ?? n.typeName ?? n.type ?? 'system',
          title: n.title || n.notificationType?.typeName || 'Notification',
          message: n.message || '',
          read: Boolean(n.readAt ?? n.isRead ?? n.read),
          createdAt: n.createdAt,
        })));
      })
      .catch(() => { /* silent */ });
  }, [user?.id]);

  const refreshItems = useCallback(() => {
    apiFetch('/api/listings')
      .then(async response => {
        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, 'Unable to load listings.'));
        }
        const rows = await response.json();
        return (Array.isArray(rows) ? rows : []).map(normalizeListing).filter(Boolean);
      })
      .then(setItems)
      .catch(error => {
        if (isDemoMode) {
          setItems(mockItems);
          return;
        }
        setItems([]);
        console.error('Unable to load listings from the API.', error);
      });
  }, []);

  const refreshCategories = useCallback(() => {
    apiFetch('/api/categories')
      .then(async response => {
        if (!response.ok) {
          throw new Error(await getApiErrorMessage(response, 'Unable to load categories.'));
        }
        const rows = await response.json();
        const list = (Array.isArray(rows) ? rows : [])
          .map(row => {
            const name = String(row?.categoryName ?? '').trim();
            if (!name) return null;
            const key = name.toLowerCase();
            const label = name.charAt(0).toUpperCase() + name.slice(1);
            return { id: key, label };
          })
          .filter(Boolean);
        setCategories([{ id: 'all', label: 'All' }, ...list]);
      })
      .catch(error => {
        if (isDemoMode) {
          setCategories(builtInCategories);
          return;
        }
        console.error('Unable to load categories from the API.', error);
      });
  }, []);

  useEffect(() => {
    refreshItems();
    refreshCategories();

    const handleFocus = () => {
      refreshItems();
      refreshCategories();
      refreshRentals();
    };
    window.addEventListener('focus', handleFocus);

    // Poll periodically so realtime renting status and staff decisions reflect
    // without requiring a manual page reload.
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      refreshItems();
      refreshRentals();
    }, 8000);

    let catChannel = null;
    let listChannel = null;
    let rentalChannel = null;
    if (typeof BroadcastChannel !== 'undefined') {
      catChannel = new BroadcastChannel('rentify_categories_sync');
      catChannel.onmessage = () => refreshCategories();
      listChannel = new BroadcastChannel('rentify_listings_sync');
      listChannel.onmessage = () => refreshItems();
      rentalChannel = new BroadcastChannel('rentify_rentals_sync');
      rentalChannel.onmessage = () => refreshRentals();
    }

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.clearInterval(pollId);
      if (catChannel) catChannel.close();
      if (listChannel) listChannel.close();
      if (rentalChannel) rentalChannel.close();
    };
  }, [refreshItems, refreshCategories, refreshRentals]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('rentify_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme(t => (t === 'dark' ? 'light' : 'dark')), []);

  const login = useCallback(async ({ email, password, remember = true }) => {
    const response = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    let data = {};
    try { data = await response.json(); } catch { /* empty body */ }
    if (!response.ok) throw new Error(data.error || data.message || 'Unable to sign in.');

    // The real backend issues only { message, token, expiresAt } — no user object —
    // so rebuild the session user from the database via /me with the fresh token.
    // Demo mode returns { user } and has no /me, so keep the local mock shape there.
    const resolvedToken = data.token;
    const resolvedExpiry = data.expiresAt;
    const storage = remember ? localStorage : sessionStorage;
    const otherStorage = remember ? sessionStorage : localStorage;

    let resolvedUser;
    if (isDemoMode) {
      resolvedUser = data.user;
    } else {
      const meResponse = await apiFetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${resolvedToken}` },
      });
      if (!meResponse.ok) throw new Error('Unable to load your account details.');
      const me = await meResponse.json();
      // /login admits only customer accounts, so there is no role key — matching
      // the demo mock, where a customer carries no role either.
      resolvedUser = {
        id: me.userId,
        email: me.email,
        name: me.name || me.username,
        phone: me.phone,
        username: me.username,
        avatar: (me.email || '').slice(0, 2).toUpperCase(),
        role: me.role || me.loginType || 'User',
        loginType: me.loginType,
      };
    }

    setUser(resolvedUser);
    setIsLoggedIn(true);
    localStorage.removeItem('rentify_user');
    sessionStorage.removeItem('rentify_user');
    storage.setItem('rentify_user', JSON.stringify(resolvedUser));

    // Store the JWT + expiry for authenticated requests and stale-session detection.
    // Wipe the OTHER storage so a stale remembered token can never shadow this one.
    if (resolvedToken) {
      storage.setItem('rentify_access_token', resolvedToken);
      otherStorage.removeItem('rentify_access_token');
    }
    if (resolvedExpiry) {
      storage.setItem('rentify_token_expiry', resolvedExpiry);
      otherStorage.removeItem('rentify_token_expiry');
    }
    // Record last login time
    upsertLoginLog(resolvedUser?.email || email, 'lastLogin', new Date().toISOString());
    return resolvedUser;
  }, []);

  const updateUser = useCallback(async (updates) => {
    setUser(prev => {
      const next = { ...(prev || {}), ...updates };
      if (localStorage.getItem('rentify_user')) {
        localStorage.setItem('rentify_user', JSON.stringify(next));
      } else if (sessionStorage.getItem('rentify_user')) {
        sessionStorage.setItem('rentify_user', JSON.stringify(next));
      }
      return next;
    });
    if (!isDemoMode) {
      if (updates && ('phone' in updates || 'name' in updates || 'email' in updates)) {
        try {
          const payload = {};
          if (updates.name !== undefined) payload.fullName = updates.name;
          if (updates.email !== undefined) payload.email = updates.email;
          if (updates.phone !== undefined) payload.phone = updates.phone;
          const res = await apiFetch('/api/auth/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.user) {
              setUser(prev => {
                const merged = { ...(prev || {}), ...data.user };
                if (localStorage.getItem('rentify_user')) {
                  localStorage.setItem('rentify_user', JSON.stringify(merged));
                } else if (sessionStorage.getItem('rentify_user')) {
                  sessionStorage.setItem('rentify_user', JSON.stringify(merged));
                }
                return merged;
              });
            }
          }
        } catch (err) {
          console.error('Failed to sync profile update:', err);
        }
      }
      refreshItems();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
    }
  }, [refreshItems]);

  const register = useCallback(async ({ name, email, password }) => {
    // The "Full name" field on the register form must split into the two
    // database columns the backend demands: Customer.FirstName / Customer.LastName.
    const fullName = (name || '').trim();
    const spaceIndex = fullName.search(/\s+/);
    const firstName = spaceIndex > 0 ? fullName.slice(0, spaceIndex) : fullName;
    const lastName = spaceIndex > 0 ? fullName.slice(spaceIndex + 1).trim() : '';
    const response = await apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        firstName,
        lastName,
        // `fullName` is only read by the demo-mode mock; the real backend
        // ignores unknown fields and binds firstName/lastName straight to the
        // Customer row it creates.
        fullName,
      }),
    });
    let data = {};
    try { data = await response.json(); } catch { /* empty body */ }
    if (!response.ok) throw new Error(data.error || data.message || 'Unable to create the account.');
    // Demo mode returns { user }; the real backend returns only { message },
    // so build a minimal local user here to keep every caller consistent.
    return data.User ?? data.user ?? { email: (email || '').trim().toLowerCase(), name: fullName };
  }, []);

  const logout = useCallback(async () => {
    // Record last logout time before clearing user
    if (user?.email) {
      upsertLoginLog(user.email, 'lastLogout', new Date().toISOString());
    }
    // Tell the backend to invalidate the session before wiping local state.
    // Best-effort: a network failure must not trap the user on the client.
    if (!isDemoMode) {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore — local clear always proceeds
      }
    }
    setUser(null);
    setIsLoggedIn(false);
    clearAuthStorage();
  }, [user?.email]);

  // Owner auth shares the same demo credential path — these aliases let
  // owner-facing pages sign in without a separate backend.
  const loginOwner = login;
  const registerOwner = register;

  const [unreadMessageCount, setUnreadMessageCount] = useState(0);

  const refreshUnreadMessageCount = useCallback(async () => {
    if (isDemoMode || !user?.id) return 0;
    try {
      const response = await apiFetch('/api/messages/unread-count');
      if (!response.ok) return unreadMessageCount;
      const data = await response.json();
      const count = Number(data?.unreadCount) || 0;
      setUnreadMessageCount(count);
      return count;
    } catch {
      return unreadMessageCount;
    }
  }, [user?.id, unreadMessageCount]);

  useEffect(() => {
    if (isDemoMode || !user?.id) {
      setUnreadMessageCount(0);
      return;
    }
    refreshUnreadMessageCount();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const addNotification = useCallback((notification) => {
    setNotifications(prev => [{ id: Date.now(), read: false, ...notification }, ...prev]);
  }, []);

  const deleteNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
    if (!isDemoMode && user?.id && Number.isInteger(Number(id))) {
      apiFetch(`/api/notifications/${id}`, { method: 'DELETE' }).catch(() => {});
    }
  }, [user?.id]);

  const markNotificationRead = useCallback((id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    if (!isDemoMode && user?.id && Number.isInteger(Number(id))) {
      apiFetch(`/api/notifications/${id}/read`, { method: 'PUT' }).catch(() => {});
    }
  }, [user?.id]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    if (!isDemoMode && user?.id) {
      apiFetch('/api/notifications/read-all', { method: 'PUT' }).catch(() => {});
    }
  }, [user?.id]);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
    if (!isDemoMode && user?.id) {
      apiFetch('/api/notifications', { method: 'DELETE' }).catch(() => {});
    }
  }, [user?.id]);

  const toggleFavorite = useCallback((id) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      if (isDemoMode) localStorage.setItem('rentify_demo_favorites', JSON.stringify([...next]));
      return next;
    });
    if (!isDemoMode) {
      refreshItems();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
    }
  }, [refreshItems]);

  const addRental = useCallback((rental) => {
    const newRental = {
      ...rental,
      item: rental.itemTitle || rental.item.title,
      itemId: rental.itemId || rental.item.id,
      image: rental.image || rental.item.image,
      startDate: new Date(rental.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      endDate: new Date(rental.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      status: rental.status || 'upcoming',
    };
    setRentals(prev => {
      const next = [newRental, ...prev];
      if (isDemoMode) {
        const demoRentals = next.filter(item => !Object.values(mockRentals).flat().some(sample => sample.id === item.id));
        localStorage.setItem('rentify_demo_rentals', JSON.stringify(demoRentals));
      }
      return next;
    });
    if (!isDemoMode) {
      refreshItems();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
    }
  }, [refreshItems]);

  const updateRental = useCallback((id, updates) => {
    setRentals(prev => {
      const next = prev.map(r => r.id === id ? { ...r, ...updates } : r);
      if (isDemoMode) {
        const demoRentals = next.filter(item => !Object.values(mockRentals).flat().some(sample => sample.id === item.id));
        localStorage.setItem('rentify_demo_rentals', JSON.stringify(demoRentals));
        const storedUpdates = readStoredRentalUpdates();
        const rental = next.find(item => String(item.id) === String(id));
        if (rental) {
          storedUpdates[String(id)] = {
            ...storedUpdates[String(id)],
            ...updates,
          };
          localStorage.setItem('rentify_demo_rental_updates', JSON.stringify(storedUpdates));
        }
      }
      return next;
    });
    if (!isDemoMode) {
      refreshItems();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
    }
  }, [refreshItems]);

  const isFavorited = useCallback((id) => favorites.has(id), [favorites]);

  const addToCart = useCallback((item) => {
    setCart(prev => {
      if (prev.some(c => c.id === item.id)) return prev;
      const next = [...prev, { ...item, addedAt: Date.now() }];
      localStorage.setItem('rentify_cart', JSON.stringify(next));
      return next;
    });
    if (!isDemoMode) {
      refreshItems();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
    }
  }, [refreshItems]);

  const removeFromCart = useCallback((itemId) => {
    setCart(prev => {
      const next = prev.filter(c => c.id !== itemId);
      localStorage.setItem('rentify_cart', JSON.stringify(next));
      return next;
    });
    if (!isDemoMode) {
      refreshItems();
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('rentify_listings_sync');
        ch.postMessage('updated');
        ch.close();
      }
    }
  }, [refreshItems]);

  const isInCart = useCallback((itemId) => cart.some(c => c.id === itemId), [cart]);

  const value = useMemo(() => ({
    isLoggedIn, setIsLoggedIn,
    user, setUser, updateUser,
    login, loginOwner, register, registerOwner, logout,
    items,
    refreshItems,
    categories,
    refreshCategories,
    unreadMessageCount,
    messageError: null,
    refreshUnreadMessageCount,
    favorites, toggleFavorite, isFavorited,
    rentals, refreshRentals, addRental, updateRental,
    notifications, addNotification, deleteNotification,
    markNotificationRead, markAllNotificationsRead, clearNotifications,
    cart, addToCart, removeFromCart, isInCart,
    theme, setTheme, toggleTheme,
  }), [
    isLoggedIn, user, items, refreshItems, categories, refreshCategories, unreadMessageCount, favorites, rentals,
    notifications, cart, theme,
    updateUser, login, loginOwner, register, registerOwner, logout,
    refreshUnreadMessageCount, toggleFavorite, isFavorited,
    addRental, updateRental, refreshRentals, addNotification, deleteNotification,
    markNotificationRead, markAllNotificationsRead, clearNotifications,
    addToCart, removeFromCart, isInCart, toggleTheme,
  ]);

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

AppProvider.propTypes = { children: PropTypes.node.isRequired }

export function useApp() {
  return useContext(AppContext);
}
