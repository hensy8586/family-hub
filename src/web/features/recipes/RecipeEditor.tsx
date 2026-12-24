import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import {
  recipeDraft,
  type Ingredient,
  type RecipeDraft,
  type Step,
} from '../../../contracts/recipes'
import { operationKey } from '../../app/private'

function lineId() {
  const text = operationKey()
  return (
    text.slice(0, 8) +
    '-' +
    text.slice(8, 12) +
    '-4' +
    text.slice(13, 16) +
    '-8' +
    text.slice(17, 20) +
    '-' +
    text.slice(20)
  )
}
const blankIngredient = (): Ingredient => ({
  id: lineId(),
  name: '',
  quantity: '',
  unit: '',
  notes: '',
  optional: false,
})
const blankStep = (): Step => ({ id: lineId(), text: '' })
export const newRecipe = (): RecipeDraft => ({
  title: '',
  description: '',
  category: '',
  tags: [],
  favorite: false,
  prepMinutes: 0,
  cookMinutes: 0,
  servings: 4,
  ingredients: [blankIngredient()],
  steps: [blankStep()],
  preparation: '',
  variations: '',
})

function order<T>(rows: T[], index: number, direction: number) {
  const updated = [...rows]
  const [entry] = updated.splice(index, 1)
  if (entry !== undefined) updated.splice(index + direction, 0, entry)
  return updated
}
function OrderControls({
  index,
  length,
  label,
  move,
  remove,
}: {
  index: number
  length: number
  label: string
  move: (direction: number) => void
  remove: () => void
}) {
  return (
    <div className="recipe-order">
      <button
        type="button"
        aria-label={'Move ' + label + ' up'}
        disabled={index === 0}
        onClick={() => move(-1)}
      >
        <ArrowUp aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={'Move ' + label + ' down'}
        disabled={index === length - 1}
        onClick={() => move(1)}
      >
        <ArrowDown aria-hidden="true" />
      </button>
      <button type="button" aria-label={'Remove ' + label} disabled={length === 1} onClick={remove}>
        <Trash2 aria-hidden="true" />
      </button>
    </div>
  )
}
interface Props {
  initial: RecipeDraft
  newEntry: boolean
  busy: boolean
  save: (recipe: RecipeDraft) => void
  cancel: () => void
}
export function RecipeEditor({ initial, newEntry, busy, save, cancel }: Props) {
  const [draft, setDraft] = useState(initial)
  const [tags, setTags] = useState(initial.tags.join(', '))
  const [error, setError] = useState('')
  const update = (fields: Partial<RecipeDraft>) =>
    setDraft((current) => ({ ...current, ...fields }))
  const ingredient = (index: number, change: Partial<Ingredient>) =>
    update({
      ingredients: draft.ingredients.map((row, i) => (i === index ? { ...row, ...change } : row)),
    })
  return (
    <form
      className="recipe-sheet recipe-editor"
      onSubmit={(event) => {
        event.preventDefault()
        const checked = recipeDraft.safeParse({
          ...draft,
          tags:
            tags === initial.tags.join(', ')
              ? initial.tags
              : tags
                  .split(/[,，]/)
                  .map((t) => t.trim())
                  .filter(Boolean),
        })
        if (!checked.success) {
          const field = checked.error.issues[0]?.path.join(' · ')
          setError(
            'Check ' +
              (field || 'the recipe fields') +
              '. Enter a title, valid quantities, and at least one ingredient and step.',
          )
          return
        }
        setError('')
        save(checked.data)
      }}
    >
      <fieldset disabled={busy}>
        <legend>{newEntry ? 'New recipe' : 'Edit recipe'}</legend>
        <div className="recipe-fields">
          <label className="wide">
            Recipe title
            <input
              autoFocus
              required
              maxLength={160}
              value={draft.title}
              onChange={(e) => update({ title: e.target.value })}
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
          <label>
            Category
            <input
              maxLength={60}
              value={draft.category}
              onChange={(e) => update({ category: e.target.value })}
            />
          </label>
          <label>
            Tags (comma separated)
            <input value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          <label>
            Prep minutes
            <input
              type="number"
              min="0"
              max="9999"
              required
              value={draft.prepMinutes}
              onChange={(e) => update({ prepMinutes: Number(e.target.value) })}
            />
          </label>
          <label>
            Cook minutes
            <input
              type="number"
              min="0"
              max="9999"
              required
              value={draft.cookMinutes}
              onChange={(e) => update({ cookMinutes: Number(e.target.value) })}
            />
          </label>
          <label>
            Base servings
            <input
              type="number"
              min="1"
              max="999"
              required
              value={draft.servings || ''}
              onChange={(e) => update({ servings: Number(e.target.value) })}
            />
          </label>
          <label className="recipe-check">
            <input
              type="checkbox"
              checked={draft.favorite}
              onChange={(e) => update({ favorite: e.target.checked })}
            />
            Favorite
          </label>
        </div>
        <h2>Ingredients</h2>
        <p className="recipe-muted">Enter amounts like 1½, 2–3, or 适量. Keep the unit separate.</p>
        <ol className="recipe-editor-list">
          {draft.ingredients.map((row, index) => (
            <li key={row.id}>
              <div className="recipe-line-title">
                <strong>Ingredient {index + 1}</strong>
                <OrderControls
                  label={'ingredient ' + (index + 1)}
                  index={index}
                  length={draft.ingredients.length}
                  move={(delta) => update({ ingredients: order(draft.ingredients, index, delta) })}
                  remove={() =>
                    update({ ingredients: draft.ingredients.filter((item) => item.id !== row.id) })
                  }
                />
              </div>
              <div className="recipe-fields">
                <label className="wide">
                  Name
                  <input
                    aria-label={'Ingredient ' + (index + 1) + ' name'}
                    required
                    maxLength={160}
                    value={row.name}
                    onChange={(e) => ingredient(index, { name: e.target.value })}
                  />
                </label>
                <label>
                  Quantity
                  <input
                    aria-label={'Ingredient ' + (index + 1) + ' quantity'}
                    maxLength={40}
                    value={row.quantity}
                    onChange={(e) => ingredient(index, { quantity: e.target.value })}
                  />
                </label>
                <label>
                  Unit
                  <input
                    aria-label={'Ingredient ' + (index + 1) + ' unit'}
                    maxLength={30}
                    value={row.unit}
                    onChange={(e) => ingredient(index, { unit: e.target.value })}
                  />
                </label>
                <label className="wide">
                  Ingredient notes
                  <input
                    maxLength={600}
                    value={row.notes}
                    onChange={(e) => ingredient(index, { notes: e.target.value })}
                  />
                </label>
                <label className="recipe-check wide">
                  <input
                    type="checkbox"
                    checked={row.optional}
                    onChange={(e) => ingredient(index, { optional: e.target.checked })}
                  />
                  Optional ingredient
                </label>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={draft.ingredients.length >= 80}
          onClick={() => update({ ingredients: [...draft.ingredients, blankIngredient()] })}
        >
          <Plus aria-hidden="true" />
          Add ingredient
        </button>
        <h2>Instructions</h2>
        <ol className="recipe-editor-list">
          {draft.steps.map((step, index) => (
            <li key={step.id}>
              <div className="recipe-line-title">
                <strong>Step {index + 1}</strong>
                <OrderControls
                  label={'step ' + (index + 1)}
                  index={index}
                  length={draft.steps.length}
                  move={(delta) => update({ steps: order(draft.steps, index, delta) })}
                  remove={() =>
                    update({ steps: draft.steps.filter((item) => item.id !== step.id) })
                  }
                />
              </div>
              <label>
                Instructions
                <textarea
                  aria-label={'Step ' + (index + 1) + ' instructions'}
                  rows={3}
                  maxLength={3000}
                  required
                  value={step.text}
                  onChange={(e) =>
                    update({
                      steps: draft.steps.map((item, i) =>
                        i === index ? { ...item, text: e.target.value } : item,
                      ),
                    })
                  }
                />
              </label>
            </li>
          ))}
        </ol>
        <button
          type="button"
          disabled={draft.steps.length >= 80}
          onClick={() => update({ steps: [...draft.steps, blankStep()] })}
        >
          <Plus aria-hidden="true" />
          Add step
        </button>
        <div className="recipe-fields recipe-extra">
          <label className="wide">
            Preparation notes
            <textarea
              rows={3}
              maxLength={3000}
              value={draft.preparation}
              onChange={(e) => update({ preparation: e.target.value })}
            />
          </label>
          <label className="wide">
            Substitutions and variations
            <textarea
              rows={3}
              maxLength={3000}
              value={draft.variations}
              onChange={(e) => update({ variations: e.target.value })}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="recipe-error">
            {error}
          </p>
        )}
        <div className="recipe-actions">
          <button className="primary">{newEntry ? 'Create recipe' : 'Save changes'}</button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  )
}
