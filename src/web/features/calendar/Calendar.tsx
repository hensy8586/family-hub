import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import {
  calendarPage,
  eventSaved,
  type EventCommand,
  type EventDraft,
  type EventOccurrence,
  type ResolvedSpan,
} from '../../../contracts/calendar'
import type { Session } from '../../../contracts/session'
import { dateOnly } from '../../../contracts/tasks'
import { fields, monthStart, shiftMonth, weekStart } from '../../../domain/calendar-time'
import { householdDate, shiftDate } from '../../../domain/task-dates'
import { PracticeAccess } from '../../app/PracticeAccess'
import { useAccess, useProjection, operationKey, send, RequestError } from '../../app/private'
import { CalendarViews, formatDay, formatTime, type View } from './CalendarViews'
import { EventForm, newEvent } from './EventForm'
import './calendar.css'

export default function Calendar() {
  const { session, clear } = useAccess()
  return session.data ? (
    <CalendarWorkspace key={session.data.id} session={session.data} clear={clear} />
  ) : (
    <PracticeAccess session={session} title="Calendar" art="/calendar.svg" />
  )
}

function formSpan(span: ResolvedSpan): EventDraft['span'] {
  return span.kind === 'allDay'
    ? span
    : {
        kind: 'timed',
        start: span.start,
        end: span.end,
        zone: span.zone,
        startFold: span.startFold,
        endFold: span.endFold,
      }
}
function dateRange(view: View, anchor: string) {
  const from =
    view === 'Month' ? weekStart(monthStart(anchor)) : view === 'Week' ? weekStart(anchor) : anchor
  return { from, to: shiftDate(from, view === 'Month' ? 42 : view === 'Week' ? 7 : 14) }
}
type Editor = {
  mode: 'create' | 'event' | 'series' | 'occurrence' | 'split'
  draft: EventDraft
  item?: EventOccurrence
}
type Attempt = { command: EventCommand; version?: number; key: string; start: number }
type Selection = { id: string; slot: string }

function CalendarWorkspace({ session, clear }: { session: Session; clear: () => void }) {
  const [params, setParams] = useSearchParams()
  const requested = params.get('view')
  const [preferred, setPreferred] = useState<View>(() =>
    window.matchMedia('(max-width: 620px)').matches ? 'Agenda' : 'Month',
  )
  const view: View =
    requested === 'Week' || requested === 'Agenda' || requested === 'Month' ? requested : preferred
  const [today, setToday] = useState(() => householdDate(new Date(), 'America/Chicago'))
  const date = dateOnly.safeParse(params.get('date'))
  const anchor = date.success ? date.data : today
  const { from, to } = dateRange(view, anchor)
  const query = useProjection(
    session,
    'calendar?' + new URLSearchParams({ from, to }),
    calendarPage,
    clear,
  )
  const data = query.data
  useEffect(() => {
    if (data) setToday(data.today)
  }, [data])
  const zone = data?.zone ?? 'America/Chicago'
  const [editor, setEditor] = useState<Editor>()
  const [chosen, setChosen] = useState<Selection>()
  const [dismissed, setDismissed] = useState(false)
  const [confirm, setConfirm] = useState<'occurrence' | 'series'>()
  const [notice, setNotice] = useState('')
  const [issue, setIssue] = useState('')
  const [retry, setRetry] = useState<Attempt>()
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const panel = useRef<HTMLElement>(null)
  const personal = session.kind === 'adult'
  const locked = busy || !!retry
  const shown =
    chosen ??
    (!dismissed && params.get('event')
      ? { id: params.get('event'), slot: params.get('slot') }
      : null)
  const selected = data?.events.find((o) => o.id === shown?.id && o.slot === shown?.slot)
  const selectionKey = selected ? selected.id + '/' + selected.slot : ''
  useEffect(() => {
    if (selectionKey && !editor) panel.current?.focus()
  }, [selectionKey, editor])

  function close() {
    setChosen(undefined)
    setDismissed(true)
    setEditor(undefined)
    setConfirm(undefined)
    setIssue('')
    setRetry(undefined)
  }
  function navigate(value: string, mode = view) {
    close()
    setPreferred(mode)
    setParams({ view: mode, date: value })
  }
  function previous(direction: number) {
    navigate(
      view === 'Month'
        ? shiftMonth(anchor, direction)
        : shiftDate(anchor, direction * (view === 'Week' ? 7 : 14)),
    )
  }
  async function write(command: EventCommand, version?: number, saved?: Attempt) {
    if (sending.current) return
    const attempt = saved ?? { command, version, key: operationKey(), start: Date.now() }
    if (!query.online) {
      setRetry(attempt)
      setIssue('Offline. Reconnect to save.')
      return
    }
    if (Date.now() - attempt.start >= 86400000) {
      setRetry(undefined)
      setIssue('The retry window expired. Refresh and check the calendar before saving again.')
      return
    }
    sending.current = true
    setBusy(true)
    setRetry(undefined)
    setIssue('')
    setNotice('')
    try {
      const response = await send(
        'calendar/changes',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': attempt.key,
            ...(version ? { 'If-Match': `"${version}"` } : {}),
          },
          body: JSON.stringify(command),
        },
        session,
      )
      eventSaved.parse(await response.json())
      close()
      await query.refetch()
      if (command.type === 'create' || command.type === 'edit' || command.type === 'split') {
        const day = command.event.span.start.slice(0, 10)
        if (day < from || day >= to) navigate(day)
      }
      setNotice(
        command.type === 'archive'
          ? 'Event removed.'
          : command.type === 'exception' && !command.replacement
            ? 'Occurrence canceled.'
            : 'Event saved.',
      )
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        clear()
        return
      }
      if (!(error instanceof RequestError) || error.status >= 500) {
        setRetry(attempt)
        setIssue('Save unconfirmed. Retry safely with the same request.')
      } else {
        setIssue(error.message)
        if (error.status === 412) await query.refetch()
      }
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  function open(event: EventOccurrence) {
    close()
    setChosen({ id: event.id, slot: event.slot })
    setNotice('')
  }
  function edit(item: EventOccurrence, mode: Editor['mode']) {
    const original = item.original
    const draft =
      mode === 'series'
        ? { ...fields(original), span: formSpan(original.span), repeat: original.repeat }
        : {
            ...fields(item),
            span: formSpan(item.span),
            repeat: mode === 'split' ? original.repeat : null,
          }
    setEditor({ mode, draft, item })
    setConfirm(undefined)
    setIssue('')
  }
  function submit(draft: EventDraft) {
    if (!editor) return
    const item = editor.item
    if (!item) {
      void write({ type: 'create', event: draft })
      return
    }
    const { id, version, slot, exceptionVersion } = item
    if (editor.mode === 'occurrence') {
      void write(
        {
          type: 'exception',
          id,
          slot,
          revision: exceptionVersion,
          replacement: { ...fields(draft), span: draft.span },
        },
        version,
      )
      return
    }
    if (editor.mode === 'split') {
      void write({ type: 'split', id, slot, event: draft }, version)
      return
    }
    void write({ type: 'edit', id, event: draft }, version)
  }
  async function signOut() {
    try {
      await send('auth/logout', { method: 'POST' }, session)
      clear()
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) clear()
      else setIssue('Couldn’t sign out. Try again.')
    }
  }
  const rangeTitle =
    view === 'Month'
      ? formatDay(anchor, { month: 'long', year: 'numeric' })
      : formatDay(from, { month: 'short', day: 'numeric' }) +
        ' – ' +
        formatDay(shiftDate(to, -1), { month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <div className="calendar-workspace">
      <div className="calendar-head">
        <h1>Calendar</h1>
        <div className="calendar-actions">
          <span role="status">
            {!query.online || query.isError
              ? 'Connection unavailable'
              : data
                ? 'Synced'
                : 'Connecting…'}
          </span>
          <button disabled={query.isFetching} onClick={() => void query.refetch()}>
            Refresh
          </button>
        </div>
      </div>
      <div className="calendar-toolbar">
        <div className="calendar-actions" role="group" aria-label="Calendar views">
          {(['Month', 'Week', 'Agenda'] as const).map((mode) => (
            <button
              key={mode}
              aria-pressed={view === mode}
              disabled={locked || !!editor}
              onClick={() => navigate(anchor, mode)}
            >
              {mode}
            </button>
          ))}
        </div>
        {personal && (
          <button
            className="primary"
            disabled={!data || locked || !!editor}
            onClick={() => {
              close()
              setEditor({ mode: 'create', draft: newEvent(anchor) })
              setNotice('')
            }}
          >
            <Plus aria-hidden="true" />
            New event
          </button>
        )}
      </div>
      <div className="calendar-nav">
        <h2>{rangeTitle}</h2>
        <div className="calendar-actions">
          <label className="cal-jump">
            Jump to date{' '}
            <input
              type="date"
              disabled={locked || !!editor}
              value={anchor}
              onChange={(e) => {
                if (dateOnly.safeParse(e.target.value).success) navigate(e.target.value)
              }}
            />
          </label>
          <div className="calendar-arrows">
            <button
              aria-label="Previous range"
              disabled={locked || !!editor}
              onClick={() => previous(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <button disabled={locked || !!editor} onClick={() => navigate(today)}>
              Today
            </button>
            <button
              aria-label="Next range"
              disabled={locked || !!editor}
              onClick={() => previous(1)}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {issue && (
        <div className="calendar-alert" role="alert">
          <p>{issue}</p>
          {retry && (
            <button
              disabled={busy || !query.online}
              onClick={() => void write(retry.command, retry.version, retry)}
            >
              Retry save
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              setRetry(undefined)
              setIssue('')
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      {notice && (
        <p role="status" className="calendar-notice">
          {notice}
        </p>
      )}
      {editor && (
        <EventForm
          initial={editor.draft}
          zone={zone}
          mode={editor.mode}
          busy={locked}
          submit={submit}
          cancel={close}
        />
      )}
      {selected && !editor && (
        <section
          className="calendar-sheet calendar-detail"
          ref={panel}
          tabIndex={-1}
          aria-label="Event details"
        >
          <h2>{selected.title}</h2>
          <p>
            {selected.category} · {selected.recurring ? 'Repeating event' : 'One-time event'}
          </p>
          <p>
            {formatDay(selected.firstDay, { month: 'long', day: 'numeric' })}
            {selected.firstDay !== selected.lastDay
              ? ' – ' + formatDay(selected.lastDay, { month: 'long', day: 'numeric' })
              : ''}
            {selected.span.kind === 'timed'
              ? ' · ' +
                formatTime(selected.span.startUtc, zone) +
                ' – ' +
                formatTime(selected.span.endUtc, zone)
              : ' · All day'}
          </p>
          {selected.span.kind === 'timed' && selected.span.zone !== zone && (
            <p>Event time zone · {selected.span.zone}</p>
          )}
          {selected.location && <p>{selected.location}</p>}
          {selected.description && <p>{selected.description}</p>}
          {personal && (
            <div className="calendar-actions">
              {selected.recurring ? (
                <>
                  <button disabled={locked} onClick={() => edit(selected, 'occurrence')}>
                    Edit this occurrence
                  </button>
                  <button disabled={locked} onClick={() => edit(selected, 'series')}>
                    Edit series details
                  </button>
                  <button disabled={locked} onClick={() => edit(selected, 'split')}>
                    This and following
                  </button>
                  <button disabled={locked} onClick={() => setConfirm('occurrence')}>
                    Cancel this occurrence
                  </button>
                </>
              ) : (
                <button disabled={locked} onClick={() => edit(selected, 'event')}>
                  Edit event
                </button>
              )}
              <button disabled={locked} onClick={() => setConfirm('series')}>
                {selected.recurring ? 'Remove entire series' : 'Remove event'}
              </button>
            </div>
          )}
          {confirm && (
            <div className="calendar-alert">
              <p>
                {confirm === 'occurrence'
                  ? 'Cancel only this occurrence?'
                  : selected.recurring
                    ? 'Remove the entire series?'
                    : 'Remove this event?'}
              </p>
              <button
                disabled={locked}
                onClick={() => {
                  const { id, version, slot, exceptionVersion } = selected
                  void write(
                    confirm === 'occurrence'
                      ? {
                          type: 'exception',
                          id,
                          slot,
                          revision: exceptionVersion,
                          replacement: null,
                        }
                      : { type: 'archive', id },
                    version,
                  )
                }}
              >
                Confirm removal
              </button>
              <button disabled={locked} onClick={() => setConfirm(undefined)}>
                Keep event
              </button>
            </div>
          )}
          <button disabled={locked} onClick={close}>
            Close details
          </button>
        </section>
      )}
      {data && !query.masked ? (
        <CalendarViews
          data={data}
          view={view}
          anchor={anchor}
          selected={anchor}
          select={(value) => {
            if (!locked && !editor) navigate(value)
          }}
          open={(item) => {
            if (!locked && !editor) open(item)
          }}
        />
      ) : (
        <p className="calendar-sheet" role="status">
          {query.isError || !query.online ? 'Reconnect to see your calendar.' : 'Loading calendar…'}
        </p>
      )}
      <div className="calendar-profile">
        <strong>{session.name}</strong>
        <span>{zone}</span>
        <button onClick={() => void signOut()}>Sign out</button>
      </div>
    </div>
  )
}
