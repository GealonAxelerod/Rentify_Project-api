import { API_BASE_URL, isDemoMode } from './api'

/**
 * Subscribe to the admin real-time notification SSE stream using fetch + ReadableStream
 * (so we can send the Authorization: Bearer token header). Returns an unsubscribe function.
 */
export function subscribeAdminNotificationStream({ onNotification, onStatusChange } = {}) {
  if (isDemoMode || typeof window === 'undefined') {
    onStatusChange?.('offline')
    return () => {}
  }

  let cancelled = false
  let controller = null
  let reconnectTimer = null

  async function connect() {
    if (cancelled) return
    const token = localStorage.getItem('rentify_access_token') || sessionStorage.getItem('rentify_access_token')
    if (!token) {
      onStatusChange?.('offline')
      return
    }

    controller = new AbortController()
    const endpoint = API_BASE_URL
      ? new URL('/api/admin/notifications/stream', API_BASE_URL).toString()
      : '/api/admin/notifications/stream'

    try {
      const response = await fetch(endpoint, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
        },
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        throw new Error(`Stream failed (${response.status})`)
      }

      onStatusChange?.('live')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (!cancelled) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        let boundary = buffer.indexOf('\n\n')
        while (boundary !== -1) {
          const rawEvent = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)

          const dataLines = rawEvent
            .split('\n')
            .filter(line => line.startsWith('data:'))
            .map(line => line.slice(5).trim())

          if (dataLines.length > 0) {
            try {
              const payload = JSON.parse(dataLines.join('\n'))
              onNotification?.(payload)
            } catch {
              // ignore malformed keepalive/event payload
            }
          }

          boundary = buffer.indexOf('\n\n')
        }
      }
    } catch {
      if (!cancelled) {
        onStatusChange?.('reconnecting')
      }
    }

    if (!cancelled) {
      reconnectTimer = setTimeout(connect, 3000)
    }
  }

  connect()

  return () => {
    cancelled = true
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (controller) controller.abort()
  }
}
