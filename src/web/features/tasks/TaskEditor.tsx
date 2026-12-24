import { useState } from 'react'
import type { TaskDraft, TaskPage } from '../../../contracts/tasks'
import { taskInput } from '../../../contracts/tasks'
import { nextDates } from '../../../domain/task-dates'

export const blankTask: TaskDraft = {
  title: '',
  notes: '',
  assigneeId: null,
  category: '',
  priority: 'normal',
  dueDate: null,
  recurrence: null,
  step: 1,
  untilDate: null,
}

interface Props {
  initial: TaskDraft
  members: TaskPage['members']
  mode: 'create' | 'edit' | 'split'
  locked: boolean
  save: (task: TaskDraft) => void
  cancel: () => void
}

export function TaskEditor({ initial, members, mode, locked, save, cancel }: Props) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  function field<K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) {
    setDraft((old) => ({ ...old, [key]: value }))
  }
  const scheduleLocked = mode === 'edit' && !!initial.recurrence
  const checked = taskInput.safeParse(draft)
  const preview = checked.success ? nextDates(checked.data) : []
  return (
    <form
      className="task-editor"
      onSubmit={(event) => {
        event.preventDefault()
        if (checked.success) save(checked.data)
        else setError('Enter a title and valid schedule. A repeat needs a first date.')
      }}
    >
      <fieldset disabled={locked}>
        <legend>
          {mode === 'create' ? 'New task' : mode === 'split' ? 'This and following' : 'Edit task'}
        </legend>
        {mode === 'split' && (
          <p>The new schedule starts here. Earlier occurrences stay on the original schedule.</p>
        )}
        <label className="wide">
          Task title
          <input
            autoFocus
            required
            maxLength={160}
            value={draft.title}
            onChange={(e) => field('title', e.target.value)}
          />
        </label>
        <label>
          {draft.recurrence ? 'First date' : 'Due date'}
          <input
            type="date"
            required={!!draft.recurrence}
            disabled={scheduleLocked}
            value={draft.dueDate ?? ''}
            onChange={(e) => field('dueDate', e.target.value || null)}
          />
        </label>
        <label>
          Assigned to
          <select
            value={draft.assigneeId ?? ''}
            onChange={(e) => field('assigneeId', e.target.value || null)}
          >
            <option value="">Anyone</option>
            {members
              .filter((m) => m.active || m.id === initial.assigneeId)
              .map((m) => (
                <option key={m.id} value={m.id} disabled={!m.active}>
                  {m.name}
                  {m.active ? '' : ' (inactive)'}
                </option>
              ))}
          </select>
        </label>
        <label>
          Priority
          <select
            aria-label="Priority"
            value={draft.priority}
            onChange={(e) => {
              const value = e.target.value
              if (value === 'low' || value === 'normal' || value === 'high')
                field('priority', value)
            }}
          >
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label>
          Category
          <input
            maxLength={60}
            value={draft.category}
            onChange={(e) => field('category', e.target.value)}
          />
        </label>
        {mode !== 'edit' && (
          <label>
            Repeat
            <select
              value={draft.recurrence ?? ''}
              onChange={(e) => {
                const value = e.target.value
                if (
                  value === 'daily' ||
                  value === 'weekly' ||
                  value === 'monthly' ||
                  value === 'yearly'
                )
                  field('recurrence', value)
                else setDraft((old) => ({ ...old, recurrence: null, step: 1, untilDate: null }))
              }}
            >
              {mode === 'create' && <option value="">Doesn’t repeat</option>}
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
        )}
        {draft.recurrence && !scheduleLocked && (
          <>
            <label>
              Repeat interval
              <input
                type="number"
                min="1"
                max="99"
                required
                value={draft.step || ''}
                onChange={(e) => field('step', Number(e.target.value))}
              />
            </label>
            <label>
              Last date (optional)
              <input
                type="date"
                min={draft.dueDate ?? undefined}
                value={draft.untilDate ?? ''}
                onChange={(e) => field('untilDate', e.target.value || null)}
              />
            </label>
            {preview.length > 0 && <p className="wide">Next dates · {preview.join(' · ')}</p>}
          </>
        )}
        <label className="wide">
          Notes
          <textarea
            rows={2}
            maxLength={1500}
            value={draft.notes}
            onChange={(e) => field('notes', e.target.value)}
          />
        </label>
        {error && (
          <p className="wide" role="alert">
            {error}
          </p>
        )}
        <div className="task-actions wide">
          <button className="primary" type="submit">
            {mode === 'create' ? 'Add task' : 'Save changes'}
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  )
}
