import { Link } from 'react-router'
import { summary } from '../../contracts/groceries'
import type { Session } from '../../contracts/session'
import { useAccess, useProjection } from './private'

export function ShoppingSummary() {
  const { session, clear } = useAccess()
  return session.data ? <Counts key={session.data.id} session={session.data} clear={clear} /> : null
}
function Counts({ session, clear }: { session: Session; clear: () => void }) {
  const query = useProjection(session, 'groceries/summary', summary, clear)
  if (query.masked || !query.data?.lists.length) return null
  return (
    <section className="shopping-summary" aria-label="Grocery summary">
      <h2>Still needed</h2>
      {query.isError || !query.online ? <span>Last known counts</span> : null}
      {query.data.lists.map((list) => (
        <Link key={list.id} to={'/groceries?list=' + list.id}>
          {list.name} · {list.remaining}
        </Link>
      ))}
    </section>
  )
}
