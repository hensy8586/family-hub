import type { List, ItemInput } from '../../../contracts/groceries'

interface Props {
  draft: ItemInput
  setDraft: (value: ItemInput) => void
  personal: boolean
  editing: boolean
  lists: List[]
  remove: () => void
}
export function ItemFields({ draft, setDraft, personal, editing, lists, remove }: Props) {
  return (
    <div className="fields">
      {(['quantity', 'unit', 'category', 'notes'] as const).map((key) =>
        key === 'notes' && !personal ? null : (
          <label key={key}>
            {key[0]?.toUpperCase() + key.slice(1)}
            <input
              maxLength={{ quantity: 40, unit: 30, category: 60, notes: 600 }[key]}
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
            />
          </label>
        ),
      )}
      {editing && (
        <>
          <label>
            Move to
            <select
              value={draft.listId}
              onChange={(e) => setDraft({ ...draft, listId: e.target.value })}
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="danger" onClick={remove}>
            Remove item
          </button>
        </>
      )}
    </div>
  )
}
