import { useState } from 'react'
import {
  calendarCategory,
  eventDraft,
  type EventDraft,
  type EventSpan,
} from '../../../contracts/calendar'
import { localInstants, resolveEvent } from '../../../domain/calendar-time'
import { shiftDate } from '../../../domain/task-dates'

export function newEvent(date: string): EventDraft {
  return {
    title: '',
    description: '',
    location: '',
    category: 'Family',
    important: false,
    span: { kind: 'allDay', start: date, end: shiftDate(date, 1) },
    repeat: null,
  }
}
interface Props {
  initial: EventDraft
  zone: string
  mode: 'create' | 'event' | 'series' | 'occurrence' | 'split'
  busy: boolean
  submit: (draft: EventDraft) => void
  cancel: () => void
}
const headings = {
  create: 'New event',
  event: 'Edit event',
  series: 'Edit series details',
  occurrence: 'Edit this occurrence',
  split: 'This and following',
}
export function EventForm({ initial, zone, mode, busy, submit, cancel }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const { span, repeat } = draft
  const canChangeTime = mode !== 'series'
  const canRepeat = mode === 'create' || mode === 'event' || mode === 'split'
  const update = (change: Partial<EventDraft>) =>
    setDraft((previous) => ({ ...previous, ...change }))
  function switchKind(allDay: boolean) {
    if (allDay && span.kind === 'timed') {
      const start = span.start.slice(0, 10)
      update({
        span: {
          kind: 'allDay',
          start,
          end: shiftDate(span.end.slice(0, 10) < start ? start : span.end.slice(0, 10), 1),
        },
      })
    } else if (!allDay && span.kind === 'allDay') {
      update({
        span: {
          kind: 'timed',
          start: span.start + 'T09:00',
          end: shiftDate(span.end, -1) + 'T10:00',
          zone,
        },
      })
    }
  }
  function dateField(key: 'start' | 'end', value: string) {
    if (span.kind === 'allDay') {
      const stored = key === 'end' && value ? shiftDate(value, 1) : value
      const next = { ...span, [key]: stored }
      if (key === 'start' && value && (!span.end || value >= span.end))
        next.end = shiftDate(value, 1)
      update({ span: next })
    } else {
      const next: EventSpan = {
        ...span,
        [key]: value,
        [key === 'start' ? 'startFold' : 'endFold']: undefined,
      }
      if (key === 'start' && value && value >= span.end) {
        next.end = value.slice(0, 10) + 'T' + span.end.slice(11)
        if (next.end <= value) next.end = shiftDate(value.slice(0, 10), 1) + value.slice(10)
        next.endFold = undefined
      }
      update({ span: next })
    }
  }
  function ambiguous(value: string) {
    if (span.kind !== 'timed' || repeat || !value) return false
    try {
      return localInstants(value, span.zone).length > 1
    } catch {
      return false
    }
  }
  return (
    <form
      className="calendar-sheet event-form"
      onSubmit={(event) => {
        event.preventDefault()
        setError('')
        const checked = eventDraft.safeParse(draft)
        if (!checked.success) {
          setError('Enter a title and valid dates. The last day must follow the start.')
          return
        }
        try {
          resolveEvent(checked.data)
        } catch (problem) {
          const message = problem instanceof Error ? problem.message : 'Check the event dates.'
          setError(
            message.startsWith('Invalid time zone')
              ? 'Enter a valid time zone like America/Chicago.'
              : message,
          )
          return
        }
        submit(checked.data)
      }}
    >
      <fieldset disabled={busy}>
        <legend>{headings[mode]}</legend>
        {mode === 'split' && <p className="wide">Earlier events keep their original schedule.</p>}
        <label className="wide">
          Event title
          <input
            required
            autoFocus
            maxLength={160}
            value={draft.title}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <label>
          Category
          <select
            aria-label="Event category"
            value={draft.category}
            onChange={(e) => {
              const value = calendarCategory.safeParse(e.target.value)
              if (value.success) update({ category: value.data })
            }}
          >
            {calendarCategory.options.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="calendar-checkbox">
          <input
            type="checkbox"
            checked={draft.important}
            onChange={(e) => update({ important: e.target.checked })}
          />
          Important date
        </label>
        {canChangeTime && (
          <>
            <label className="calendar-checkbox wide">
              <input
                type="checkbox"
                checked={span.kind === 'allDay'}
                onChange={(e) => switchKind(e.target.checked)}
              />
              All day
            </label>
            <label>
              {span.kind === 'allDay' ? 'First day' : 'Starts'}
              <input
                type={span.kind === 'allDay' ? 'date' : 'datetime-local'}
                required
                value={span.start}
                onChange={(e) => dateField('start', e.target.value)}
              />
            </label>
            <label>
              {span.kind === 'allDay' ? 'Last day' : 'Ends'}
              <input
                type={span.kind === 'allDay' ? 'date' : 'datetime-local'}
                required
                value={span.kind === 'allDay' && span.end ? shiftDate(span.end, -1) : span.end}
                onChange={(e) => dateField('end', e.target.value)}
              />
            </label>
            {span.kind === 'timed' && (
              <>
                <label className="wide">
                  Event time zone
                  <input
                    required
                    maxLength={100}
                    value={span.zone}
                    onChange={(e) =>
                      update({
                        span: {
                          ...span,
                          zone: e.target.value,
                          startFold: undefined,
                          endFold: undefined,
                        },
                      })
                    }
                  />
                </label>
                {(['start', 'end'] as const).map(
                  (key) =>
                    ambiguous(span[key]) && (
                      <label key={key}>
                        Repeated {key} time
                        <select
                          required
                          value={span[key === 'start' ? 'startFold' : 'endFold'] ?? ''}
                          onChange={(e) => {
                            const value = e.target.value
                            update({
                              span: {
                                ...span,
                                [key === 'start' ? 'startFold' : 'endFold']:
                                  value === 'earlier' || value === 'later' ? value : undefined,
                              },
                            })
                          }}
                        >
                          <option value="">Choose occurrence</option>
                          <option value="earlier">Earlier</option>
                          <option value="later">Later</option>
                        </select>
                      </label>
                    ),
                )}
              </>
            )}
            {canRepeat && (
              <label>
                Repeat
                <select
                  aria-label="Event repeat"
                  value={repeat?.frequency ?? ''}
                  onChange={(e) => {
                    const value = e.target.value
                    update({
                      repeat:
                        value === 'daily' ||
                        value === 'weekly' ||
                        value === 'monthly' ||
                        value === 'yearly'
                          ? {
                              frequency: value,
                              step: repeat?.step ?? 1,
                              until: repeat?.until ?? null,
                            }
                          : null,
                    })
                  }}
                >
                  <option value="">Doesn’t repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
            )}
            {canRepeat && repeat && (
              <>
                <label>
                  Repeat interval
                  <input
                    type="number"
                    min="1"
                    max="99"
                    required
                    value={repeat.step || ''}
                    onChange={(e) =>
                      update({ repeat: { ...repeat, step: Number(e.target.value) } })
                    }
                  />
                </label>
                <label>
                  Last repeat date
                  <input
                    type="date"
                    min={span.start.slice(0, 10)}
                    value={repeat.until ?? ''}
                    onChange={(e) =>
                      update({ repeat: { ...repeat, until: e.target.value || null } })
                    }
                  />
                </label>
                <p className="wide cal-muted">
                  Repeats skip dates that don’t exist. During a clock change, they skip a missing
                  time or use the earlier of two repeated times.
                </p>
              </>
            )}
          </>
        )}
        <label className="wide">
          Location
          <input
            maxLength={180}
            value={draft.location}
            onChange={(e) => update({ location: e.target.value })}
          />
        </label>
        <label className="wide">
          Description
          <textarea
            rows={2}
            maxLength={1500}
            value={draft.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </label>
        {error && (
          <p className="calendar-error wide" role="alert">
            {error}
          </p>
        )}
        <div className="calendar-actions wide">
          <button className="primary">{mode === 'create' ? 'Create event' : 'Save changes'}</button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  )
}
