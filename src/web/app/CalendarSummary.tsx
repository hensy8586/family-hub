import { Link } from 'react-router'
import { upcomingCalendar } from '../../contracts/calendar'
import type { Session } from '../../contracts/session'
import { useAccess, useProjection } from './private'

export function CalendarSummary() {
  const { session, clear } = useAccess()
  return session.data ? <Dates key={session.data.id} session={session.data} clear={clear} /> : null
}
function Dates({ session, clear }: { session: Session; clear: () => void }) {
  const query = useProjection(session, 'calendar/upcoming', upcomingCalendar, clear)
  if (query.masked || !query.data?.events.length) return null
  const { today, events } = query.data
  return (
    <section className="shopping-summary" aria-label="Important dates">
      <h2>Important dates</h2>
      {events.map((event) => {
        const date = event.firstDay < today ? today : event.firstDay
        const day = new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(date + 'T00:00:00Z'))
        return (
          <Link
            key={event.id + '/' + event.slot}
            to={
              '/calendar?' +
              new URLSearchParams({ date, view: 'Agenda', event: event.id, slot: event.slot })
            }
          >
            {day} · {event.title}
          </Link>
        )
      })}
      {(!query.online || query.isError) && <span>Last known dates</span>}
    </section>
  )
}
