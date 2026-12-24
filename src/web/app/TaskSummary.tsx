import { Link } from 'react-router'
import { taskSummarySchema } from '../../contracts/tasks'
import type { Session } from '../../contracts/session'
import { useAccess, useProjection } from './private'

export function TaskSummary() {
  const { session, clear } = useAccess()
  return session.data ? <Counts key={session.data.id} session={session.data} clear={clear} /> : null
}
function Counts({ session, clear }: { session: Session; clear: () => void }) {
  const query = useProjection(session, 'tasks/summary', taskSummarySchema, clear)
  if (query.masked || !query.data || (!query.data.dueToday && !query.data.undated)) return null
  return (
    <section className="shopping-summary" aria-label="Task summary">
      <h2>Tasks</h2>
      <Link to="/tasks">
        {query.data.dueToday} due today · {query.data.undated} anytime
      </Link>
      {(!query.online || query.isError) && <span>Last known counts</span>}
    </section>
  )
}
