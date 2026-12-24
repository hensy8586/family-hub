import { useLayoutEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ListPicker, type ListForm } from './ListPicker'
import { ItemFields } from './ItemFields'
import { Rows, quantity } from './Rows'
import { ChevronDown, Pencil, Search, ShoppingBasket, Trash2 } from 'lucide-react'
import type { Groceries, Item, ItemInput, List, Patch } from '../../../contracts/groceries'
import type { Session } from '../../../contracts/session'
import { RequestError, operationKey } from '../../app/private'
import { save, type Intent } from './api'

interface Props {
  session: Session
  data: Groceries
  offline: boolean
  clear: () => void
  reload: () => Promise<void>
}
interface Attempt {
  intent: Intent
  key: string
  started: number
}
const empty = { name: '', quantity: '', unit: '', category: '', notes: '' }
const normalize = (s: string) => s.normalize('NFC').toLowerCase()

export function Board({ session, data, offline, clear, reload }: Props) {
  const [params, setParams] = useSearchParams()
  const selected = params.get('list')
  const [draftSource, setDraftSource] = useState<string>()
  const active = draftSource || selected
  const current = active ? data.lists.find((l) => l.id === active) : data.lists[0]
  const personal = session.kind === 'adult'
  const [listForm, setListForm] = useState<ListForm | null>(null)
  const [editing, setEditing] = useState<Item>()
  const [draft, setDraft] = useState<ItemInput>({ ...empty, listId: '' })
  const [details, setDetails] = useState(false)
  const [removal, setRemoval] = useState<{
    resource: 'lists' | 'items'
    record: List | Item
    count: number
  }>()
  const [saving, setSaving] = useState<Intent>()
  const [undo, setUndo] = useState<Intent>()
  const [failure, setFailure] = useState<{ message: string; conflict?: Intent; retry?: Attempt }>()
  const input = useRef<HTMLInputElement>(null)
  const editor = useRef<HTMLFormElement>(null)
  const [notice, setNotice] = useState('')
  const locked = !!saving || !!failure?.retry
  const refocus = useRef(false)
  useLayoutEffect(() => {
    if (!locked && refocus.current) {
      refocus.current = false
      input.current?.focus()
    }
  }, [locked])
  const rows = data.items.filter((i) => i.listId === current?.id)
  const [term, setTerm] = useState('')
  const [category, setCategory] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const filter = params.get('status') ?? ''
  const matches = rows.filter(
    (i) =>
      (!category || category === i.category) &&
      normalize([i.name, i.category, i.notes, quantity(i)].join(' ')).includes(
        normalize(term.trim()),
      ),
  )
  const categories = [...new Set(rows.map((i) => i.category).filter(Boolean))].sort()
  const needed = rows.filter((i) => !i.checkedAt).length

  function clearFilters(id: string) {
    setTerm('')
    setCategory('')
    setParams(id ? { list: id } : {}, { replace: true })
  }
  function resetEditor() {
    setDraftSource(undefined)
    setEditing(undefined)
    setDraft({ ...empty, listId: '' })
    setDetails(false)
    setListForm(null)
    setRemoval(undefined)
    setFailure(undefined)
  }
  function select(id: string) {
    resetEditor()
    clearFilters(id)
    setNotice('')
    setUndo(undefined)
  }
  function edit(item: Item) {
    resetEditor()
    const { listId, name, quantity, unit, category, notes } = item
    setDraft({ listId, name, quantity, unit, category, notes })
    setDraftSource(item.listId)
    setEditing(item)
    setDetails(true)
    input.current?.focus()
    editor.current?.scrollIntoView({ block: 'center' })
  }
  async function perform(
    intent: Intent,
    attempt: Attempt = { intent, key: operationKey(), started: Date.now() },
  ) {
    if (saving) return
    if (offline) {
      setUndo(undefined)
      setNotice('')
      setFailure({ message: 'Offline. Reconnect to save.', retry: attempt })
      return
    }
    if (Date.now() - attempt.started >= 86400000) {
      setFailure({ message: 'Retry expired. Check the list before saving again.' })
      return
    }
    setFailure(undefined)
    setSaving(intent)
    setNotice('')
    setUndo(undefined)
    try {
      const result = await save(session, intent, attempt.key)
      await reload()
      const { fields, resource, id } = intent
      if (fields?.checked !== undefined) {
        setUndo({ resource, id, version: result.version, fields: { checked: !fields.checked } })
        setNotice(fields.checked ? 'Checked off.' : 'Returned to still needed.')
      } else if (resource === 'lists') {
        resetEditor()
        if (!id) select(result.id)
        if (!fields) clearFilters('')
        setNotice(!id ? 'List created.' : fields ? 'List renamed.' : 'List removed.')
      } else {
        resetEditor()
        setNotice(
          !id
            ? 'Added to list.'
            : !fields
              ? 'Item removed.'
              : fields.listId && fields.listId !== current?.id
                ? 'Item moved.'
                : 'Item saved.',
        )
        if (!id) {
          clearFilters(fields?.listId ?? '')
          refocus.current = true
        }
      }
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        clear()
        return
      }
      const ambiguous = !(error instanceof RequestError) || error.status >= 500
      setFailure({
        message: ambiguous
          ? 'Save unconfirmed. Retry safely with the same request.'
          : error.message,
        retry: ambiguous ? attempt : undefined,
        conflict: error instanceof RequestError && error.status === 412 ? intent : undefined,
      })
      await reload()
    } finally {
      setSaving(undefined)
    }
  }
  function submitItem() {
    if (!current || !draft.name.trim() || locked || failure?.conflict) return
    if (!editing) {
      void perform({ resource: 'items', fields: { ...draft, listId: current.id } })
      return
    }
    const fields: Patch = {}
    for (const key of ['name', 'quantity', 'unit', 'category', 'notes', 'listId'] as const) {
      if (draft[key] !== editing[key]) fields[key] = draft[key]
    }
    if (!Object.keys(fields).length) {
      resetEditor()
      return
    }
    void perform({ resource: 'items', id: editing.id, version: editing.version, fields })
  }
  const conflict = failure?.conflict
  const itemNow =
    conflict?.resource === 'items' ? data.items.find((i) => i.id === conflict.id) : undefined
  const latest =
    conflict?.resource === 'lists' ? data.lists.find((l) => l.id === conflict.id) : itemNow
  const retry = failure?.retry
  const confirm = removal
  const changing = !!(
    editing ||
    listForm ||
    confirm ||
    Object.values(draft).some(Boolean) ||
    details ||
    failure
  )
  return (
    <>
      <div className="grocery-layout">
        <ListPicker
          data={data}
          current={current}
          personal={personal}
          disabled={locked || changing}
          locked={locked || !!failure?.conflict}
          listForm={listForm}
          setListForm={setListForm}
          select={select}
          perform={perform}
          resetEditor={resetEditor}
        />
        <div className="paper">
          {failure && (
            <div className="problem" role="alert">
              <p>{failure.message}</p>
              {retry && (
                <button
                  disabled={offline || !!saving}
                  onClick={() => void perform(retry.intent, retry)}
                >
                  Retry save
                </button>
              )}
              {conflict && latest && (
                <>
                  <p>
                    Latest version · {latest.name}{' '}
                    {itemNow
                      ? [
                          quantity(itemNow),
                          itemNow.category,
                          itemNow.notes,
                          itemNow.checkedAt ? 'Completed' : 'Still needed',
                          data.lists.find((l) => l.id === itemNow.listId)?.name,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : ''}
                  </p>
                  {conflict.fields && (
                    <button
                      disabled={!!saving}
                      onClick={() => void perform({ ...conflict, version: latest.version })}
                    >
                      Reapply my changes
                    </button>
                  )}
                </>
              )}
              <button disabled={!!saving} onClick={resetEditor}>
                {failure.conflict ? 'Discard changes' : 'Dismiss'}
              </button>
            </div>
          )}
          {(notice || saving) && (
            <div className="notice" role="status">
              {saving ? 'Saving…' : notice}
              {undo && !changing && <button onClick={() => void perform(undo)}>Undo</button>}
            </div>
          )}
          {confirm && (
            <div className="problem" role="group" aria-label="Confirm removal">
              <p>
                Remove “{confirm.record.name}”
                {confirm.resource === 'lists'
                  ? ' and its ' + confirm.count + (confirm.count === 1 ? ' item' : ' items')
                  : ''}
                ?
              </p>
              <button
                disabled={locked || !!failure}
                onClick={() =>
                  void perform({
                    resource: confirm.resource,
                    id: confirm.record.id,
                    version: confirm.record.version,
                  })
                }
              >
                Confirm removal
              </button>
              <button disabled={locked} onClick={() => setRemoval(undefined)}>
                Cancel
              </button>
            </div>
          )}
          {!current && active ? (
            <div className="start-list">
              <p>This list is no longer available.</p>
              {draft.name && <p>Your unsaved item · {draft.name}</p>}
              <button
                onClick={() => {
                  resetEditor()
                  clearFilters('')
                }}
              >
                {draft.name ? 'Discard draft and view lists' : 'View available lists'}
              </button>
            </div>
          ) : !current ? (
            <div className="start-list">
              <ShoppingBasket aria-hidden="true" />
              <h2>Ready for a shopping trip?</h2>
              <p>
                {personal
                  ? 'Create your first list for a store or a weekly shop.'
                  : 'Ask an adult to create a list first.'}
              </p>
            </div>
          ) : (
            <>
              <div className="list-heading">
                <div>
                  <h2>{current.name}</h2>
                  <p>
                    {needed} needed · {rows.length - needed} completed
                  </p>
                </div>
                {personal && (
                  <div>
                    <button
                      disabled={locked || changing}
                      aria-label="Rename list"
                      onClick={() => setListForm({ list: current, name: current.name })}
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      disabled={locked || changing}
                      aria-label="Remove list"
                      onClick={() =>
                        setRemoval({ record: current, resource: 'lists', count: rows.length })
                      }
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
              <form
                ref={editor}
                className="entry"
                onSubmit={(e) => {
                  e.preventDefault()
                  submitItem()
                }}
              >
                <fieldset disabled={locked || !!confirm || !!listForm || !!failure?.conflict}>
                  <div className="quick">
                    <input
                      ref={input}
                      required
                      aria-label="Item name"
                      placeholder="Add an item…"
                      maxLength={160}
                      autoComplete="off"
                      enterKeyHint="done"
                      value={draft.name}
                      onChange={(e) => {
                        setDraftSource(current.id)
                        setDraft({ ...draft, name: e.target.value })
                      }}
                    />
                    <button className="primary" disabled={!draft.name.trim()}>
                      {editing ? 'Save' : 'Add'}
                    </button>
                  </div>
                  <div className="entry-actions">
                    <button
                      type="button"
                      aria-expanded={details}
                      onClick={() => setDetails(!details)}
                    >
                      Details <ChevronDown aria-hidden="true" />
                    </button>
                    {rows.length > 0 && !editing && !details && !draft.name && (
                      <button
                        type="button"
                        aria-expanded={filterOpen}
                        onClick={() => setFilterOpen(!filterOpen)}
                      >
                        <Search aria-hidden="true" />
                        {term || filter || category ? 'Filters active' : 'Search & filter'}
                      </button>
                    )}
                    {(Object.values(draft).some(Boolean) || editing || details) && (
                      <button type="button" onClick={resetEditor}>
                        Cancel
                      </button>
                    )}
                  </div>
                  {details && (
                    <ItemFields
                      draft={draft}
                      setDraft={(value) => {
                        setDraftSource(current.id)
                        setDraft(value)
                      }}
                      personal={personal}
                      editing={!!editing}
                      lists={data.lists}
                      remove={() => {
                        if (editing) setRemoval({ resource: 'items', record: editing, count: 1 })
                      }}
                    />
                  )}
                </fieldset>
              </form>
              {rows.length > 0 ? (
                <>
                  {filterOpen && (
                    <div className="filters">
                      <label>
                        <Search aria-hidden="true" />
                        <input
                          type="search"
                          aria-label="Search items"
                          placeholder="Search"
                          value={term}
                          onChange={(e) => setTerm(e.target.value)}
                        />
                      </label>
                      <select
                        aria-label="Category filter"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        <option value="">All categories</option>
                        {categories.map((cat) => (
                          <option key={cat}>{cat}</option>
                        ))}
                      </select>
                      <select
                        aria-label="Status filter"
                        value={filter}
                        onChange={(e) =>
                          setParams({ list: current.id, status: e.target.value }, { replace: true })
                        }
                      >
                        <option value="">All items</option>
                        <option value="needed">Still needed</option>
                        <option value="done">Completed</option>
                      </select>
                    </div>
                  )}
                  {!matches.some((i) => filter === '' || (filter === 'done') === !!i.checkedAt) && (
                    <p>
                      No matching items.{' '}
                      <button onClick={() => clearFilters(current.id)}>Clear filters</button>
                    </p>
                  )}
                  <Rows
                    matches={matches}
                    filter={filter}
                    saving={saving}
                    disabled={locked || changing}
                    canEdit={personal}
                    onCheck={(item) =>
                      void perform({
                        resource: 'items',
                        id: item.id,
                        version: item.version,
                        fields: { checked: !item.checkedAt },
                      })
                    }
                    edit={edit}
                  />
                </>
              ) : (
                <p className="empty">Your list is empty. Add the first item above.</p>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
}
