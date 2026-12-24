import { useEffect, useState, useRef } from 'react'
import { useSearchParams } from 'react-router'
import { CalendarDays, Check, Plus, Repeat } from 'lucide-react'
import {
  taskPage,
  taskHistory,
  taskSaved,
  type TaskDraft,
  type TaskPage,
  type Occurrence,
  type TaskCommand,
} from '../../../contracts/tasks'
import type { Session } from '../../../contracts/session'
import { shiftDate } from '../../../domain/task-dates'
import { PracticeAccess } from '../../app/PracticeAccess'
import { RequestError, operationKey, send, useAccess, useProjection } from '../../app/private'
import { TaskEditor, blankTask } from './TaskEditor'
import './tasks.css'

export default function Tasks() {
  const { session, clear } = useAccess()
  return session.data ? (
    <TaskWorkspace key={session.data.id} session={session.data} clear={clear} />
  ) : (
    <PracticeAccess session={session} title="Tasks" art="/tasks.svg" />
  )
}

type Editor = { mode: 'create' | 'edit' | 'split'; initial: TaskDraft; item?: Occurrence }
type Attempt = { command: TaskCommand; version?: number; key: string; started: number }
const describe = (date: string | null) =>
  date
    ? new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(date + 'T00:00:00Z'))
    : 'No due date'
function status(item: Occurrence, today: string) {
  if (item.state === 'completed') return 'Completed'
  if (item.state === 'skipped') return 'Skipped'
  if (!item.date) return 'Anytime'
  if (item.date < today) return 'Overdue'
  if (item.date === today) return 'Today'
  return 'Upcoming'
}
function draftOf(task: Occurrence['task']): TaskDraft {
  const { title, notes, category, priority, assigneeId, dueDate, recurrence, step, untilDate } =
    task
  return { title, notes, category, priority, assigneeId, dueDate, recurrence, step, untilDate }
}
function TaskWorkspace({ session, clear }: { session: Session; clear: () => void }) {
  const [params, setParams] = useSearchParams()
  const from = params.get('from')
  const query = useProjection(
    session,
    'tasks' + (from ? '?from=' + encodeURIComponent(from) : ''),
    taskPage,
    clear,
  )
  const [tab, setTab] = useState(params.get('status') === 'completed' ? 'Completed' : 'Open')
  const changeRange = (value?: string) => setParams(value ? { from: value } : {})
  const [message, setMessage] = useState('')
  async function logout() {
    try {
      await send('auth/logout', { method: 'POST' }, session)
      clear()
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) clear()
      else setMessage('Couldn’t sign out. Try again.')
    }
  }
  return (
    <div className="tasks-workspace">
      <header className="tasks-head">
        <h1>Tasks</h1>
        <div>
          <span role="status">
            {!query.online || query.isError
              ? 'Connection unavailable'
              : query.dataUpdatedAt
                ? 'Synced ' +
                  new Date(query.dataUpdatedAt).toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : 'Connecting…'}
          </span>
          <button disabled={query.isFetching} onClick={() => void query.refetch()}>
            Refresh
          </button>
        </div>
      </header>
      <div className="task-tabs" role="group" aria-label="Task view">
        {['Open', 'Completed', ...(session.kind === 'adult' ? ['Skipped', 'History'] : [])].map(
          (name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ),
        )}
      </div>
      {tab === 'History' ? (
        <History session={session} clear={clear} />
      ) : query.data && (!query.masked || session.kind === 'adult') ? (
        <TaskBoard
          data={query.data}
          tab={tab}
          session={session}
          clear={clear}
          offline={!query.online}
          refresh={async () => {
            await query.refetch()
          }}
          range={changeRange}
        />
      ) : (
        <p role="status">
          {query.isError || !query.online ? 'Reconnect to view tasks.' : 'Loading tasks…'}
        </p>
      )}
      <div className="task-profile">
        <strong>{session.name}</strong> <button onClick={() => void logout()}>Sign out</button>
        {message && <p role="alert">{message}</p>}
      </div>
    </div>
  )
}
function History({ session, clear }: { session: Session; clear: () => void }) {
  const [before, setBefore] = useState<number>()
  const query = useProjection(
    session,
    'tasks/history' + (before ? '?before=' + before : ''),
    taskHistory,
    clear,
  )
  return (
    <section className="task-sheet" aria-label="Task history">
      {query.isError ? (
        <p>
          Couldn’t load history. <button onClick={() => void query.refetch()}>Retry</button>
        </p>
      ) : !query.data ? (
        <p role="status">Loading history…</p>
      ) : (
        <>
          {query.data.events.length === 0 ? (
            <p>No task activity yet.</p>
          ) : (
            <ol className="task-history">
              {query.data.events.map((row) => (
                <li key={row.sequence}>
                  <strong>{row.title}</strong>
                  <span>
                    {row.action} · {row.actor} · {new Date(row.at).toLocaleString()}
                  </span>
                  {row.date && <small>Due {describe(row.date)}</small>}
                </li>
              ))}
            </ol>
          )}
          {before && <button onClick={() => setBefore(undefined)}>Latest activity</button>}
          {query.data.next && (
            <button onClick={() => setBefore(query.data?.next ?? undefined)}>Older activity</button>
          )}
        </>
      )}
    </section>
  )
}
interface BoardProps {
  data: TaskPage
  tab: string
  session: Session
  offline: boolean
  clear: () => void
  refresh: () => Promise<void>
  range: (from?: string) => void
}
const labels = ['Overdue', 'Today', 'Upcoming', 'Anytime', 'Completed', 'Skipped']
const priorities = { high: 0, normal: 1, low: 2 }
function TaskBoard({ data, tab, session, offline, clear, refresh, range }: BoardProps) {
  const [editor, setEditor] = useState<Editor>()
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState<Occurrence>()
  const [move, setMove] = useState('')
  const [confirm, setConfirm] = useState<'skip' | 'archive'>()
  const [member, setMember] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('date')
  const [filters, setFilters] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [issue, setIssue] = useState('')
  const [retry, setRetry] = useState<Attempt>()
  const [conflict, setConflict] = useState<Attempt>()
  const saving = useRef(false)
  const quick = useRef<HTMLInputElement>(null)
  const [linkParams] = useSearchParams()
  const linkedId = linkParams.get('task')
  const linkedSlot = linkParams.get('slot')
  const linkedRow = useRef<HTMLLIElement>(null)
  const linkedPresent = data.occurrences.some(
    (item) => item.task.id === linkedId && item.slot === linkedSlot,
  )
  useEffect(() => {
    if (linkedPresent) linkedRow.current?.focus()
  }, [linkedPresent, linkedId, linkedSlot])
  const detailPanel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (details && !editor) detailPanel.current?.focus()
  }, [details, editor])
  const personal = session.kind === 'adult'
  const locked = busy || !!retry || !!conflict
  const rows = data.occurrences
    .filter((item) => {
      const state = tab === 'Open' ? 'open' : tab === 'Completed' ? 'completed' : 'skipped'
      return (
        item.state === state &&
        (!member ||
          (member === 'anyone' ? !item.task.assigneeId : item.task.assigneeId === member)) &&
        (!category || item.task.category === category)
      )
    })
    .sort(
      (a, b) =>
        (sort === 'priority'
          ? priorities[a.task.priority] - priorities[b.task.priority]
          : sort === 'title'
            ? a.task.title.localeCompare(b.task.title)
            : 0) ||
        (a.date ?? '9999').localeCompare(b.date ?? '9999') ||
        a.task.title.localeCompare(b.task.title) ||
        a.task.id.localeCompare(b.task.id) ||
        a.slot.localeCompare(b.slot),
    )
  const categories = [
    ...new Set(data.occurrences.map((item) => item.task.category).filter(Boolean)),
  ].sort()
  const live =
    details &&
    data.occurrences.find((item) => item.task.id === details.task.id && item.slot === details.slot)
  const latest =
    conflict && 'id' in conflict.command
      ? data.occurrences.find(
          (item) => item.task.id === ('id' in conflict.command ? conflict.command.id : ''),
        )
      : null

  function close() {
    setEditor(undefined)
    setDetails(undefined)
    setConfirm(undefined)
    setIssue('')
    setConflict(undefined)
    setRetry(undefined)
  }
  async function run(command: TaskCommand, version?: number, request?: Attempt) {
    if (saving.current) return
    const attempt = request ?? { command, version, key: operationKey(), started: Date.now() }
    if (Date.now() - attempt.started >= 86400000) {
      setIssue('This retry expired. Refresh and review before submitting again.')
      setRetry(undefined)
      return
    }
    if (offline) {
      setRetry(attempt)
      setIssue('Offline. Reconnect to save.')
      return
    }
    saving.current = true
    setBusy(true)
    setIssue('')
    setNotice('')
    setRetry(undefined)
    setConflict(undefined)
    try {
      const response = await send(
        'tasks/changes',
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
      taskSaved.parse(await response.json())
      await refresh()
      close()
      if (command.type === 'create') {
        setTitle('')
        quick.current?.focus()
      }
      setNotice(
        command.type === 'occurrence'
          ? {
              complete: 'Task completed.',
              reopen: 'Task reopened.',
              move: 'Occurrence moved.',
              skip: 'Occurrence skipped.',
              restore: 'Occurrence restored.',
            }[command.change.action]
          : command.type === 'archive'
            ? 'Task removed.'
            : 'Task saved.',
      )
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        clear()
        return
      }
      if (!(error instanceof RequestError) || error.status >= 500) {
        setRetry(attempt)
        setIssue('Save unconfirmed. Retry with the same request.')
      } else {
        setIssue(error.message)
        if (error.status === 412) {
          setConflict(attempt)
          await refresh()
        }
      }
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  const change = (
    item: Occurrence,
    action: 'complete' | 'reopen' | 'move' | 'skip' | 'restore',
    date?: string,
  ) =>
    void run(
      {
        type: 'occurrence',
        id: item.task.id,
        slot: item.slot,
        change: { action, version: item.version, date },
      },
      item.task.version,
    )

  return (
    <>
      {personal && tab === 'Open' && (
        <form
          className="task-quick"
          onSubmit={(event) => {
            event.preventDefault()
            if (title.trim() && !locked && !editor)
              void run({ type: 'create', task: { ...blankTask, title } })
          }}
        >
          <input
            ref={quick}
            aria-label="Quick task title"
            placeholder="What needs doing?"
            required
            maxLength={160}
            readOnly={locked || !!editor}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button className="primary" disabled={locked || !!editor || !title.trim()}>
            <Plus aria-hidden="true" />
            Add
          </button>
          <button
            type="button"
            disabled={locked || !!editor}
            onClick={() => {
              close()
              setEditor({ mode: 'create', initial: { ...blankTask, title } })
            }}
          >
            More options
          </button>
        </form>
      )}
      {issue && (
        <div className="task-alert" role="alert">
          <p>{issue}</p>
          {retry && (
            <button
              disabled={busy || offline}
              onClick={() => void run(retry.command, retry.version, retry)}
            >
              Retry save
            </button>
          )}
          {latest && conflict && <p>Latest task · {latest.task.title}</p>}
          {latest && conflict?.command.type === 'edit' && editor && (
            <button
              onClick={() => {
                const submitted = conflict.command
                if (submitted.type !== 'edit') return
                const merged = draftOf(latest.task)
                for (const name of Object.keys(merged) as (keyof TaskDraft)[]) {
                  if (submitted.task[name] !== editor.initial[name])
                    Object.assign(merged, { [name]: submitted.task[name] })
                }
                setEditor({ ...editor, item: latest, initial: merged })
                setConflict(undefined)
                setIssue('Review your draft before saving against the latest task.')
              }}
            >
              Keep draft and review
            </button>
          )}
          <button disabled={busy} onClick={close}>
            {editor ? 'Discard draft' : 'Dismiss'}
          </button>
        </div>
      )}
      {notice && (
        <p className="task-notice" role="status">
          {notice}
        </p>
      )}
      {editor && (
        <TaskEditor
          key={editor.mode + (editor.item?.task.id ?? '') + (editor.item?.task.version ?? '')}
          initial={editor.initial}
          members={data.members}
          mode={editor.mode}
          locked={locked}
          cancel={close}
          save={(task) => {
            if (editor.mode === 'create') void run({ type: 'create', task })
            else if (editor.item) {
              const { id, version } = editor.item.task
              void run(
                editor.mode === 'split'
                  ? { type: 'split', id, slot: editor.item.slot, task }
                  : { type: 'edit', id, task },
                version,
              )
            }
          }}
        />
      )}
      {details && !editor && (
        <section
          ref={detailPanel}
          tabIndex={-1}
          className="task-sheet task-detail"
          aria-label="Task details"
        >
          <h2>{details.task.title}</h2>
          {details.task.notes && <p>{details.task.notes}</p>}
          <p>
            {describe(details.date)}
            {details.task.recurrence ? ' · Original slot ' + describe(details.slot) : ''}
          </p>
          {live && !live.task.archivedAt && personal && (
            <div className="task-actions">
              <button
                disabled={locked}
                onClick={() => {
                  setConfirm(undefined)
                  setEditor({ mode: 'edit', initial: draftOf(live.task), item: live })
                }}
              >
                {live.task.recurrence ? 'Edit series details' : 'Edit task'}
              </button>
              {live.task.recurrence && (
                <>
                  <button
                    disabled={locked}
                    onClick={() => {
                      setConfirm(undefined)
                      setEditor({
                        mode: 'split',
                        initial: { ...draftOf(live.task), dueDate: live.slot },
                        item: live,
                      })
                    }}
                  >
                    This and following
                  </button>
                  {live.state === 'open' && (
                    <>
                      <form
                        className="task-move"
                        onSubmit={(event) => {
                          event.preventDefault()
                          if (move && !locked) change(live, 'move', move)
                        }}
                      >
                        <label>
                          Move this occurrence
                          <input
                            type="date"
                            required
                            value={move}
                            onChange={(e) => setMove(e.target.value)}
                          />
                        </label>
                        <button disabled={locked || !move}>Move</button>
                      </form>
                      <button disabled={locked} onClick={() => setConfirm('skip')}>
                        Skip this occurrence
                      </button>
                    </>
                  )}
                  {live.state === 'skipped' && (
                    <button disabled={locked} onClick={() => change(live, 'restore')}>
                      Restore occurrence
                    </button>
                  )}
                </>
              )}
              <button disabled={locked} onClick={() => setConfirm('archive')}>
                {live.task.recurrence ? 'Remove entire series' : 'Remove task'}
              </button>
            </div>
          )}
          {confirm && live && (
            <div className="task-alert">
              <p>
                {confirm === 'skip'
                  ? 'Skip only this occurrence?'
                  : 'Remove this task and keep its history?'}
              </p>
              <button
                disabled={locked}
                onClick={() => {
                  if (confirm === 'skip') change(live, 'skip')
                  else void run({ type: 'archive', id: live.task.id }, live.task.version)
                }}
              >
                Confirm {confirm === 'skip' ? 'skip' : 'removal'}
              </button>
              <button disabled={busy} onClick={() => setConfirm(undefined)}>
                Cancel
              </button>
            </div>
          )}
          <button disabled={busy} onClick={close}>
            Close details
          </button>
        </section>
      )}
      <section className="task-sheet" aria-label={tab + ' tasks'}>
        <div className="task-range">
          <span>
            <CalendarDays aria-hidden="true" /> {describe(data.from)} –{' '}
            {describe(shiftDate(data.to, -1))}
          </span>
          <button
            disabled={locked || !!editor}
            onClick={() => setFilters(!filters)}
            aria-expanded={filters}
          >
            Filters
          </button>
        </div>
        {filters && (
          <div className="task-filters">
            <label>
              Assignee filter
              <select value={member} onChange={(e) => setMember(e.target.value)}>
                <option value="">Everyone</option>
                <option value="anyone">Unassigned</option>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category filter
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">All categories</option>
                {categories.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <label>
              Sort by
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="date">Due date</option>
                <option value="priority">Priority</option>
                <option value="title">Title</option>
              </select>
            </label>
          </div>
        )}
        {!rows.length && (
          <p className="task-empty">
            {member || category
              ? 'No matching tasks.'
              : tab === 'Open'
                ? 'Nothing to do in this date range.'
                : 'No ' + tab.toLowerCase() + ' tasks in this date range.'}
          </p>
        )}
        {labels.map((label) => {
          const items = rows.filter((item) => status(item, data.today) === label)
          if (!items.length) return null
          return (
            <section className="task-group" key={label}>
              <h2 className={label === 'Overdue' ? 'late' : ''}>{label}</h2>
              <ul>
                {items.map((item) => (
                  <li
                    key={item.task.id + '/' + item.slot}
                    className="task-row"
                    ref={
                      item.task.id === linkedId && item.slot === linkedSlot ? linkedRow : undefined
                    }
                    tabIndex={
                      item.task.id === linkedId && item.slot === linkedSlot ? -1 : undefined
                    }
                  >
                    {item.state !== 'skipped' && (
                      <button
                        className="task-tick"
                        role="checkbox"
                        aria-checked={item.state === 'completed'}
                        aria-label={item.task.title}
                        disabled={
                          locked ||
                          !!editor ||
                          !!details ||
                          !!item.task.archivedAt ||
                          (!personal && item.state === 'completed')
                        }
                        onClick={() => change(item, item.state === 'open' ? 'complete' : 'reopen')}
                      >
                        <span>{item.state === 'completed' && <Check aria-hidden="true" />}</span>
                      </button>
                    )}
                    <div>
                      <strong>{item.task.title}</strong>
                      <small>
                        {[
                          item.date ? describe(item.date) : null,
                          data.members.find((m) => m.id === item.task.assigneeId)?.name ?? 'Anyone',
                          item.task.category,
                          item.task.priority === 'high' ? 'High priority' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </div>
                    {item.task.recurrence && (
                      <span className="task-repeat" title="Repeating task">
                        <Repeat aria-hidden="true" />
                        <span>Repeats</span>
                      </span>
                    )}
                    <button
                      aria-label={'Details for ' + item.task.title}
                      disabled={locked || !!editor}
                      onClick={() => {
                        close()
                        setDetails(item)
                        setMove(item.date ?? '')
                      }}
                    >
                      Details
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
        <div className="task-actions task-pages">
          <button
            disabled={locked || !!editor || !!details || (!data.moreBefore && tab === 'Open')}
            onClick={() => range(shiftDate(data.from, -42))}
          >
            Earlier
          </button>
          <button disabled={locked || !!editor || !!details} onClick={() => range()}>
            Current range
          </button>
          <button
            disabled={locked || !!editor || !!details || (!data.moreAfter && tab === 'Open')}
            onClick={() => range(data.to)}
          >
            Later
          </button>
        </div>
      </section>
    </>
  )
}
