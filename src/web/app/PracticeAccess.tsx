import { useState } from 'react'
import { localIdentity } from '../../contracts/session'
import { send, type useAccess } from './private'

export function PracticeAccess({
  session,
  title,
  art,
}: {
  session: ReturnType<typeof useAccess>['session']
  title: string
  art: string
}) {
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
  return (
    <section className="preview">
      <img width="175" height="125" alt="" src={art} />
      <h1>{title}</h1>
      {session.isPending ? (
        <p>Checking access…</p>
      ) : session.isError ? (
        <button className="primary" onClick={() => void session.refetch()}>
          Retry connection
        </button>
      ) : import.meta.env.DEV ? (
        <>
          <p>
            Choose a practice profile. Alex and Sam share this household. Kitchen has limited
            access.
          </p>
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
