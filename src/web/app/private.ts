import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient, onlineManager } from '@tanstack/react-query'
import type { z } from 'zod'
import { sessionSchema, type Session } from '../../contracts/session'
import { apiError } from '../../contracts/health'

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
export async function send(path: string, options: RequestInit = {}, session?: Session) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timeout = window.setTimeout(abort, 15000)
  if (options.signal?.aborted) abort()
  options.signal?.addEventListener('abort', abort, { once: true })
  try {
    const response = await fetch('/api/' + path, {
      ...options,
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        ...(session
          ? { 'X-Session': session.id, ...(options.method ? { 'X-CSRF-Token': session.csrf } : {}) }
          : {}),
        ...options.headers,
      },
    })
    if (!response.ok) {
      const error = apiError.safeParse(await response.json().catch(() => null))
      throw new RequestError(
        response.status,
        error.success ? error.data.error.message : 'Could not reach Family Hub.',
      )
    }
    return response
  } finally {
    window.clearTimeout(timeout)
    options.signal?.removeEventListener('abort', abort)
  }
}

export function useAccess() {
  const client = useQueryClient()
  const clear = useCallback(() => {
    client.setQueryData(['session'], null)
    client.removeQueries({ queryKey: ['private'] })
  }, [client])
  const session = useQuery({
    queryKey: ['session'],
    retry: false,
    staleTime: 15000,
    queryFn: async ({ signal }) => {
      try {
        return sessionSchema.nullable().parse(await (await send('auth/status', { signal })).json())
      } catch (error) {
        if (error instanceof RequestError && error.status === 401) return null
        throw error
      }
    },
  })
  useEffect(() => {
    if (session.data === null) client.removeQueries({ queryKey: ['private'] })
  }, [client, session.data])
  return { session, clear }
}

// The session ID in the query key and request prevents reuse after a cookie change.
export function useProjection<T>(
  session: Session,
  path: string,
  schema: z.ZodType<T>,
  clear: () => void,
) {
  const [masked, setMasked] = useState(false)
  const [online, setOnline] = useState(() => onlineManager.isOnline())
  const wall = session.kind === 'display'
  const query = useQuery<T>({
    queryKey: ['private', session.id, path],
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchInterval: (q) => (q.state.status === 'error' ? 60000 : 30000),
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      try {
        const response = await send(path, { signal }, session)
        const result = schema.parse(await response.json())
        if (!signal.aborted && document.visibilityState === 'visible') setMasked(false)
        return result
      } catch (error) {
        if (error instanceof RequestError && error.status === 401) clear()
        throw error
      }
    },
  })
  const { refetch } = query
  useEffect(() => {
    function resume() {
      if (wall) setMasked(true)
      if (document.visibilityState === 'visible') void refetch()
    }
    function show(event: PageTransitionEvent) {
      if (event.persisted) resume()
    }
    function hide() {
      if (wall) setMasked(true)
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', show)
    window.addEventListener('pagehide', hide)
    window.addEventListener('focus', resume)
    const unsubscribe = onlineManager.subscribe((value) => {
      setOnline(value)
      if (value) resume()
      else hide()
    })
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', show)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('focus', resume)
    }
  }, [wall, refetch])
  return { ...query, online, masked: wall && (masked || query.isError || !online) }
}

export function operationKey() {
  // getRandomValues also works in early Safari 15 without crypto.randomUUID.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}
