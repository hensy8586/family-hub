import { Check, Pencil } from 'lucide-react'
import type { Item } from '../../../contracts/groceries'
import type { Intent } from './api'
export const quantity = (item: Item) => [item.quantity, item.unit].filter(Boolean).join(' ')

interface Props {
  matches: Item[]
  filter: string
  saving?: Intent
  disabled: boolean
  canEdit: boolean
  onCheck: (item: Item) => void
  edit: (item: Item) => void
}

export function Rows({ matches, filter, saving, disabled, canEdit, onCheck, edit }: Props) {
  function section(done: boolean) {
    if (filter === (done ? 'needed' : 'done')) return null
    const shown = matches.filter((i) => Boolean(i.checkedAt) === done)
    if (!shown.length) return null
    return (
      <section className="aisle">
        <h3>
          {done ? 'Completed' : 'Still needed'} <span>{shown.length}</span>
        </h3>
        <ul>
          {shown.map((item) => {
            const pending = saving?.id === item.id && saving.fields?.checked !== undefined
            const checked = pending ? saving.fields?.checked : done
            return (
              <li key={item.id} className={checked ? 'checked' : ''}>
                <button
                  type="button"
                  className="tick"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={item.name}
                  disabled={disabled}
                  onClick={() => onCheck(item)}
                >
                  <span className="box">{checked && <Check aria-hidden="true" />}</span>
                  <span className="row-text">
                    <strong>{item.name}</strong>
                    {item.notes && <small>{item.notes}</small>}
                    {item.category && <small>{item.category}</small>}
                  </span>
                  {pending ? (
                    <small>Saving…</small>
                  ) : (
                    <span className="amount">{quantity(item)}</span>
                  )}
                </button>
                {canEdit && (
                  <button
                    className="row-edit"
                    aria-label={'Edit ' + item.name}
                    disabled={disabled}
                    onClick={() => edit(item)}
                  >
                    <Pencil aria-hidden="true" />
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    )
  }

  return (
    <>
      {section(false)}
      {section(true)}
    </>
  )
}
