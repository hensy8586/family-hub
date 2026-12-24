import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Clock3, Minus, Plus, ShoppingBasket, Star, Users } from 'lucide-react'
import {
  groceryDestinations,
  servingCount,
  type Recipe,
  type RecipeCommand,
  type Ingredient,
} from '../../../contracts/recipes'
import type { Session } from '../../../contracts/session'
import { ingredientAmount } from '../../../domain/recipe-content'
import { useProjection } from '../../app/private'

export function portion(row: Ingredient, base: number, servings: number) {
  return [ingredientAmount(row, base, servings), row.unit].filter(Boolean).join(' ')
}
interface Props {
  entry: Recipe
  session: Session
  clear: () => void
  locked: boolean
  run: (command: RecipeCommand, version?: number) => Promise<boolean>
  edit: () => void
  lastTransfer: { recipeId: string; listId: string } | null
  startTransfer: () => void
}
export function RecipeDetail({
  entry,
  session,
  clear,
  locked,
  run,
  edit,
  lastTransfer,
  startTransfer,
}: Props) {
  const { recipe, id, version } = entry
  const [target, setTarget] = useState<number>()
  const [transfer, setTransfer] = useState<{ entry: Recipe; servings: number }>()
  const [confirm, setConfirm] = useState(false)
  const servings = target ?? recipe.servings
  const adult = session.kind === 'adult'
  function changeServings(next: number) {
    if (servingCount.safeParse(next).success) setTarget(next)
  }
  return (
    <article aria-label="Recipe details" className="recipe-detail">
      <Link className="recipe-back" to="/recipes">
        <ArrowLeft aria-hidden="true" />
        All recipes
      </Link>
      <header className="recipe-detail-head">
        <div>
          {recipe.category && <p className="recipe-kicker">{recipe.category}</p>}
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="recipe-description">{recipe.description}</p>}
          <div className="recipe-meta">
            <span>
              <Clock3 aria-hidden="true" />
              {recipe.prepMinutes} min prep · {recipe.cookMinutes} min cook
            </span>
            <span>
              <Users aria-hidden="true" />
              Serves {recipe.servings}
            </span>
            <a className="recipe-jump" href="#recipe-instructions">
              Jump to instructions
            </a>
          </div>
          {recipe.tags.length > 0 && (
            <ul className="recipe-tags" aria-label="Tags">
              {recipe.tags.map((tag, index) => (
                <li key={index}>{tag}</li>
              ))}
            </ul>
          )}
        </div>
        {adult && (
          <div className="recipe-actions">
            <button
              aria-pressed={recipe.favorite}
              disabled={locked}
              onClick={() =>
                void run({ type: 'favorite', id, favorite: !recipe.favorite }, version)
              }
            >
              <Star aria-hidden="true" />
              {recipe.favorite ? 'Favorited' : 'Favorite'}
            </button>
            <button disabled={locked} onClick={edit}>
              Edit recipe
            </button>
            <button disabled={locked} onClick={() => void run({ type: 'duplicate', id }, version)}>
              Duplicate
            </button>
          </div>
        )}
      </header>
      <div className="recipe-reading">
        <section className="recipe-sheet recipe-ingredients">
          <h2>Ingredients</h2>
          <div className="serving-controls">
            <label>
              Servings{' '}
              <input
                type="number"
                aria-label="Desired servings"
                min="1"
                max="999"
                value={servings}
                onChange={(e) => changeServings(Number(e.target.value))}
              />
            </label>
            <button
              aria-label="Decrease servings"
              disabled={servings <= 1}
              onClick={() => changeServings(servings - 1)}
            >
              <Minus aria-hidden="true" />
            </button>
            <button
              aria-label="Increase servings"
              disabled={servings >= 999}
              onClick={() => changeServings(servings + 1)}
            >
              <Plus aria-hidden="true" />
            </button>
            {servings !== recipe.servings && (
              <button onClick={() => setTarget(undefined)}>Reset</button>
            )}
          </div>
          <ul className="ingredient-list">
            {recipe.ingredients.map((row) => (
              <li key={row.id}>
                <div>
                  <strong>{row.name}</strong>
                  {row.optional && <small className="recipe-muted">Optional</small>}
                  {row.notes && <small>{row.notes}</small>}
                </div>
                <span>{portion(row, recipe.servings, servings)}</span>
              </li>
            ))}
          </ul>
          {adult && (
            <button
              className="primary"
              disabled={locked || !!transfer}
              onClick={() => {
                startTransfer()
                setTransfer({ entry, servings })
              }}
            >
              <ShoppingBasket aria-hidden="true" />
              Send to groceries
            </button>
          )}
          {transfer && (
            <Transfer
              entry={transfer.entry}
              servings={transfer.servings}
              session={session}
              clear={clear}
              locked={locked}
              run={run}
              sentTo={lastTransfer?.recipeId === entry.id ? lastTransfer.listId : undefined}
              close={() => setTransfer(undefined)}
            />
          )}
        </section>
        <section
          className="recipe-sheet recipe-instructions"
          id="recipe-instructions"
          tabIndex={-1}
        >
          {recipe.preparation && (
            <>
              <h2>Before you start</h2>
              <p className="recipe-prose">{recipe.preparation}</p>
            </>
          )}
          <h2>Instructions</h2>
          <ol>
            {recipe.steps.map((step) => (
              <li key={step.id} className="recipe-prose">
                {step.text}
              </li>
            ))}
          </ol>
          {recipe.variations && (
            <section className="recipe-variations">
              <h2>Substitutions and variations</h2>
              <p className="recipe-prose">{recipe.variations}</p>
            </section>
          )}
        </section>
      </div>
      {adult && (
        <div className="recipe-actions recipe-footer">
          <a href={'/api/recipes/' + id + '/export/json'} download>
            Export JSON
          </a>
          <a href={'/api/recipes/' + id + '/export/markdown'} download>
            Export Markdown
          </a>
          <button disabled={locked} onClick={() => setConfirm(true)}>
            Remove recipe
          </button>
          {confirm && (
            <section className="recipe-confirm" aria-label="Confirm recipe removal">
              <p>Remove “{recipe.title}” from the cookbook?</p>
              <button disabled={locked} onClick={() => void run({ type: 'archive', id }, version)}>
                Confirm removal
              </button>
              <button onClick={() => setConfirm(false)} disabled={locked}>
                Keep recipe
              </button>
            </section>
          )}
        </div>
      )}
    </article>
  )
}

function Transfer({
  entry,
  servings,
  session,
  clear,
  locked,
  close,
  run,
  sentTo,
}: {
  sentTo?: string
  entry: Recipe
  servings: number
  session: Session
  clear: () => void
  locked: boolean
  close: () => void
  run: Props['run']
}) {
  const { recipe, id, version } = entry
  const query = useProjection(session, 'groceries/destinations', groceryDestinations, clear)
  const [destination, setDestination] = useState('')
  const [selected, setSelected] = useState(
    () => new Set(recipe.ingredients.filter((row) => !row.optional).map((row) => row.id)),
  )
  const listId = destination || (query.data?.lists.length === 1 ? query.data.lists[0]!.id : '')
  const validDestination = query.data?.lists.some((list) => list.id === listId)
  function toggle(item: string) {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(item)) next.delete(item)
      else next.add(item)
      return next
    })
  }
  return (
    <section className="transfer-panel" aria-label="Grocery transfer">
      <h3>Send ingredients</h3>
      {sentTo ? (
        <p role="status">
          Added to your grocery list.{' '}
          <Link to={'/groceries?list=' + encodeURIComponent(sentTo)}>View list</Link>
        </p>
      ) : query.isError ? (
        <p role="alert">
          Couldn’t load shopping lists.{' '}
          <button onClick={() => void query.refetch()}>Retry lists</button>
        </p>
      ) : !query.data ? (
        <p role="status">Loading shopping lists…</p>
      ) : query.data.lists.length === 0 ? (
        <p>
          Create a <Link to="/groceries">grocery list</Link> first.
        </p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!locked && validDestination && selected.size)
              void run(
                { type: 'transfer', id, listId, servings, ingredients: [...selected] },
                version,
              )
          }}
        >
          <p>
            Preview for {servings} {servings === 1 ? 'serving' : 'servings'}.
          </p>
          <label>
            Destination list
            <select
              aria-label="Destination list"
              required
              value={listId}
              disabled={locked}
              onChange={(e) => setDestination(e.target.value)}
            >
              <option value="">Choose a list</option>
              {query.data.lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
          </label>
          <div className="transfer-lines">
            {recipe.ingredients.map((row) => (
              <label key={row.id} className="recipe-check">
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={selected.has(row.id)}
                  onChange={() => toggle(row.id)}
                />
                <span>
                  <strong>{row.name}</strong> {portion(row, recipe.servings, servings)}
                  {row.optional ? ' · Optional' : ''}
                  {row.notes && <small>{row.notes}</small>}
                </span>
              </label>
            ))}
          </div>
          <button className="primary" disabled={locked || !validDestination || selected.size === 0}>
            Add {selected.size} to list
          </button>
        </form>
      )}
      <button disabled={locked} onClick={close}>
        {sentTo ? 'Done' : 'Close transfer'}
      </button>
    </section>
  )
}
