import { Plus } from 'lucide-react'
import type { Groceries, List } from '../../../contracts/groceries'
import type { Intent } from './api'

export type ListForm = { list?: List; name: string }
interface Props {
  data: Groceries
  current?: List
  personal: boolean
  disabled: boolean
  locked: boolean
  listForm: ListForm | null
  setListForm: (form: ListForm | null) => void
  select: (id: string) => void
  perform: (intent: Intent) => Promise<void>
  resetEditor: () => void
}

export function ListPicker({
  data,
  current,
  personal,
  disabled,
  locked,
  listForm,
  setListForm,
  select,
  perform,
  resetEditor,
}: Props) {
  const counts = new Map<string, number>()
  for (const item of data.items)
    if (!item.checkedAt) counts.set(item.listId, (counts.get(item.listId) ?? 0) + 1)
  return (
    <aside aria-label="Shopping lists">
      <div className="basket-title">
        <img src="/groceries.svg" width="102" height="73" alt="" />
        <h2>My lists</h2>
      </div>
      <div className="list-tabs">
        {data.lists.map((l) => (
          <button
            key={l.id}
            disabled={disabled}
            aria-pressed={l.id === current?.id}
            onClick={() => select(l.id)}
          >
            <span>{l.name}</span>
            <b>{counts.get(l.id) ?? 0}</b>
          </button>
        ))}
      </div>
      {personal && !listForm && (
        <button className="new-list" disabled={disabled} onClick={() => setListForm({ name: '' })}>
          <Plus aria-hidden="true" />
          New list
        </button>
      )}
      {listForm && (
        <form
          className="list-form"
          onSubmit={(e) => {
            e.preventDefault()
            void perform({
              resource: 'lists',
              id: listForm.list?.id,
              version: listForm.list?.version,
              fields: { name: listForm.name },
            })
          }}
        >
          <label>
            List name
            <input
              autoFocus
              required
              maxLength={80}
              value={listForm.name}
              disabled={locked}
              onChange={(e) => setListForm({ ...listForm, name: e.target.value })}
            />
          </label>
          <button className="primary" disabled={locked || !listForm.name.trim()}>
            {listForm.list ? 'Save name' : 'Create list'}
          </button>
          <button type="button" disabled={locked} onClick={resetEditor}>
            Cancel
          </button>
        </form>
      )}
    </aside>
  )
}
