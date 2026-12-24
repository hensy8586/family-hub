import { Link } from 'react-router'
import { CalendarDays, CheckSquare, Repeat, Star } from 'lucide-react'
import type { CalendarPage, EventOccurrence } from '../../../contracts/calendar'
import { utcDate } from '../../../domain/calendar-time'
import { shiftDate } from '../../../domain/task-dates'

export type View = 'Month' | 'Week' | 'Agenda'
type TaskEntry = CalendarPage['tasks'][number]
export const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(utcDate(date))
export function formatTime(instant: string, zone: string) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(instant))
}
function eventTime(event: EventOccurrence, day: string, zone: string) {
  if (event.span.kind === 'allDay') return 'All day'
  if (event.firstDay < day)
    return event.lastDay === day ? 'Ends ' + formatTime(event.span.endUtc, zone) : 'Continues'
  const start = formatTime(event.span.startUtc, zone)
  return event.lastDay === day
    ? start + ' – ' + formatTime(event.span.endUtc, zone)
    : start + ' onward'
}
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
interface DayItems {
  events: EventOccurrence[]
  tasks: TaskEntry[]
}
function onDay(data: CalendarPage, date: string): DayItems {
  return {
    events: data.events.filter((event) => event.firstDay <= date && event.lastDay >= date),
    tasks: data.tasks.filter((task) => task.date === date),
  }
}
const hasRows = (day: DayItems) => day.events.length + day.tasks.length
interface Props {
  data: CalendarPage
  view: View
  anchor: string
  selected: string
  select: (date: string) => void
  open: (event: EventOccurrence) => void
}
export function CalendarViews({ data, view, anchor, selected, select, open }: Props) {
  const dates: string[] = []
  for (let date = data.from; date < data.to; date = shiftDate(date, 1)) dates.push(date)
  const chosen = onDay(data, selected)
  if (view === 'Month')
    return (
      <div className="calendar-month-layout">
        <section className="calendar-sheet" aria-label="Month calendar">
          <div className="calendar-month calendar-weekdays" aria-hidden="true">
            {weekdays.map((name) => (
              <div key={name}>{name}</div>
            ))}
          </div>
          <div className="calendar-month">
            {dates.map((date) => {
              const day = onDay(data, date)
              const count = hasRows(day)
              const previews = [
                ...day.events.map((event) => ({
                  key: event.id + '/' + event.slot,
                  title: event.title,
                  kind: 'event',
                })),
                ...day.tasks.map((task) => ({
                  key: task.taskId + '/' + task.slot,
                  title: task.title,
                  kind: 'task',
                })),
              ]
              return (
                <button
                  key={date}
                  className="month-day"
                  data-outside={date.slice(0, 7) !== anchor.slice(0, 7)}
                  aria-pressed={date === selected}
                  aria-current={date === data.today ? 'date' : undefined}
                  aria-label={
                    formatDay(date, { weekday: 'long', month: 'long', day: 'numeric' }) +
                    (count ? ', ' + count + ' ' + (count === 1 ? 'item' : 'items') : '')
                  }
                  onClick={() => select(date)}
                >
                  <span className="month-number">{Number(date.slice(8))}</span>
                  {!!count && <span className="month-count">{count}</span>}
                  <span className="month-previews" aria-hidden="true">
                    {previews.slice(0, 2).map((entry) => (
                      <span className={entry.kind} key={entry.key}>
                        {entry.title}
                      </span>
                    ))}
                    {count > 2 && <small>+{count - 2} more</small>}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
        <DayList
          date={selected}
          day={chosen}
          zone={data.zone}
          today={data.today}
          open={open}
          full
        />
      </div>
    )
  const visible = view === 'Week' ? dates : dates.filter((date) => hasRows(onDay(data, date)))
  return visible.length ? (
    <div
      className={view === 'Week' ? 'calendar-week' : 'calendar-agenda'}
      aria-label={view === 'Week' ? 'Week calendar' : 'Agenda'}
    >
      {visible.map((date) => (
        <DayList
          key={date}
          date={date}
          day={onDay(data, date)}
          zone={data.zone}
          today={data.today}
          open={open}
          full={view === 'Agenda'}
        />
      ))}
    </div>
  ) : (
    <p className="calendar-sheet calendar-empty">Nothing scheduled in this range.</p>
  )
}
function DayList({
  date,
  day,
  zone,
  today,
  open,
  full,
}: {
  date: string
  day: DayItems
  zone: string
  today: string
  open: (event: EventOccurrence) => void
  full: boolean
}) {
  return (
    <section
      className="calendar-sheet calendar-day"
      aria-label={formatDay(date, { month: 'long', day: 'numeric', weekday: 'long' })}
    >
      <h2 aria-current={date === today ? 'date' : undefined}>
        {formatDay(
          date,
          full
            ? { weekday: 'long', month: 'long', day: 'numeric' }
            : { weekday: 'short', day: 'numeric' },
        )}
        {date === today && <small>Today</small>}
      </h2>
      {!hasRows(day) ? (
        <p className="cal-muted">Nothing scheduled.</p>
      ) : (
        <ul>
          {day.events.map((item) => (
            <li key={item.id + '/' + item.slot}>
              <button className="calendar-entry event" onClick={() => open(item)}>
                <strong>
                  {item.title} {item.important && <Star aria-label="Important date" />}
                  {item.recurring && <Repeat aria-label="Repeating event" />}
                </strong>
                <small>
                  {eventTime(item, date, zone)} · {item.category}
                </small>
                {item.location && <small>{item.location}</small>}
              </button>
            </li>
          ))}
          {day.tasks.map((item) => (
            <li key={item.taskId + '/' + item.slot}>
              <Link
                className="calendar-entry task"
                to={
                  '/tasks?' +
                  new URLSearchParams({
                    from: item.date,
                    task: item.taskId,
                    slot: item.slot,
                    ...(item.completed ? { status: 'completed' } : {}),
                  }).toString()
                }
              >
                <strong>
                  <CheckSquare aria-hidden="true" />
                  {item.title}
                </strong>
                <small>{item.completed ? 'Completed task' : 'Due task'}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
export function DayIcon() {
  return <CalendarDays aria-hidden="true" />
}
