import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { localIdentity, type Session } from '../../../contracts/session'
import { groceries } from '../../../contracts/groceries'
import { send, useAccess, useProjection, RequestError } from '../../app/private'
import { Board } from './Board'
import './groceries.css'

export default function Groceries() {
  const { session, clear } = useAccess()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  async function login(name: string) {
    setBusy(true)
    try {
      await send('local/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(name),
      })
      const result = await session.refetch()
      setError(!result.data)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  if (session.data) return <Workspace key={session.data.id} session={session.data} clear={clear} />
  return (
    <section className="preview groceries">
      <img width="175" height="125" alt="" src="/groceries.svg" />
      <h1>Groceries</h1>
      {session.isPending ? (
        <p>Checking access…</p>
      ) : session.isError ? (
        <button className="primary" onClick={() => void session.refetch()}>
          Retry connection
        </button>
      ) : import.meta.env.DEV ? (
        <>
          <p>Choose a practice profile. Alex and Sam share lists. Kitchen has limited access.</p>
          <div className="profiles">
            {localIdentity.options.map((name) => (
              <button
                className="primary"
                key={name}
                disabled={busy}
                onClick={() => void login(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <p>Local demo only. Use made-up data.</p>
          {error && (
            <p role="alert">Couldn’t start the preview. Check local migrations and retry.</p>
          )}
        </>
      ) : (
        <p>Sign-in is unavailable in this build.</p>
      )}
    </section>
  )
}
function Workspace({ session, clear }: { session: Session; clear: () => void }) {
  const client = useQueryClient()
  const query = useProjection(session, 'groceries', groceries, clear)
  const [message, setMessage] = useState('')
  async function account(action: string) {
    try {
      await send('auth/' + action, { method: 'POST' }, session)
      if (action === 'logout') {
        clear()
        client.clear()
      } else setMessage('Kitchen sessions revoked.')
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        clear()
        return
      }
      setMessage('Couldn’t confirm that action. Check your connection.')
    }
  }
  const reload = async () => {
    await query.refetch()
    void client.invalidateQueries({ queryKey: ['private', session.id, 'groceries/summary'] })
  }
  const stale = !query.online || query.isError
  const synced = query.dataUpdatedAt
    ? new Date(query.dataUpdatedAt).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      })
    : ''
  return (
    <div className="shopping">
      <div className="grocery-head">
        <h1>Groceries</h1>
        <div className="sync">
          <span role="status">
            {stale ? 'Offline or unavailable · ' : ''}
            {synced ? 'Synced ' + synced : 'Connecting…'}
          </span>
          <button disabled={query.isFetching} onClick={() => void reload()}>
            Refresh
          </button>
        </div>
      </div>
      {query.data && !query.masked ? (
        <Board
          session={session}
          data={query.data}
          clear={clear}
          reload={reload}
          offline={!query.online}
        />
      ) : (
        <p role="status">{stale ? 'Reconnect to see your lists.' : 'Loading your lists…'}</p>
      )}
      <div className="profile-strip">
        <strong>{session.name}</strong>
        {session.kind === 'adult' && (
          <>
            <a href="/api/groceries/export" download>
              Export JSON
            </a>
            <button onClick={() => void account('revoke-displays')}>Revoke kitchen access</button>
          </>
        )}
        <button onClick={() => void account('logout')}>Sign out</button>
        {message && <span role="status">{message}</span>}
      </div>
    </div>
  )
}
