import { useState, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Clock3, Plus, Search, Star } from 'lucide-react'
import {
  portableRecipe,
  recipeBook,
  recipeSaved,
  type Recipe,
  type RecipeCommand,
  type RecipeDraft,
} from '../../../contracts/recipes'
import type { Session } from '../../../contracts/session'
import { recipeMatches } from '../../../domain/recipe-content'
import { PracticeAccess } from '../../app/PracticeAccess'
import { operationKey, RequestError, send, useAccess, useProjection } from '../../app/private'
import { newRecipe, RecipeEditor } from './RecipeEditor'
import { RecipeDetail } from './RecipeDetail'
import './recipes.css'

type Attempt = { command: RecipeCommand; version?: number; key: string; started: number }
type Draft = { recipe: RecipeDraft; record?: Recipe }
export default function Cookbook() {
  const { session, clear } = useAccess()
  return session.data ? (
    <Workspace key={session.data.id} session={session.data} clear={clear} />
  ) : (
    <PracticeAccess session={session} title="Recipes" art="/recipes.svg" />
  )
}

function Workspace({ session, clear }: { session: Session; clear: () => void }) {
  const query = useProjection(session, 'recipes', recipeBook, clear)
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const selected = params.get('recipe')
  const entry = query.data?.recipes.find((row) => row.id === selected)
  const [editor, setEditor] = useState<Draft>()
  const [importing, setImporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState('')
  const [notice, setNotice] = useState('')
  const [retry, setRetry] = useState<Attempt>()
  const [stale, setStale] = useState<RecipeDraft>()
  const [lastTransfer, setLastTransfer] = useState<{ recipeId: string; listId: string } | null>(
    null,
  )
  const saving = useRef(false)
  const locked = busy || !!retry
  const personal = session.kind === 'adult'
  async function run(command: RecipeCommand, version?: number, retryAttempt?: Attempt) {
    if (saving.current) return false
    const attempt = retryAttempt ?? { command, version, key: operationKey(), started: Date.now() }
    if (!query.online) {
      setIssue('Offline. Reconnect to save.')
      setRetry(attempt)
      return false
    }
    if (Date.now() - attempt.started >= 86400000) {
      setIssue('This retry expired. Refresh and check whether the change was saved.')
      setRetry(undefined)
      return false
    }
    saving.current = true
    setBusy(true)
    setRetry(undefined)
    setIssue('')
    setStale(undefined)
    setNotice('')
    try {
      const response = await send(
        'recipes/changes',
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
      const result = recipeSaved.parse(await response.json())
      if (command.type === 'transfer') {
        setLastTransfer({ recipeId: command.id, listId: command.listId })
        await client.invalidateQueries({
          queryKey: ['private', session.id],
          predicate: (q) =>
            typeof q.queryKey[2] === 'string' && q.queryKey[2].startsWith('groceries'),
        })
        setNotice(
          result.count === 1 ? 'Added 1 ingredient.' : 'Added ' + result.count + ' ingredients.',
        )
      } else {
        await query.refetch()
        setEditor(undefined)
        setImporting(false)
        if (command.type === 'archive') setParams({})
        else if (command.type !== 'favorite') setParams({ recipe: result.id })
        setNotice(
          command.type === 'import'
            ? 'Recipe imported as a new copy.'
            : command.type === 'archive'
              ? 'Recipe removed.'
              : command.type === 'duplicate'
                ? 'Recipe copied.'
                : 'Recipe saved.',
        )
      }
      return true
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        clear()
        return false
      }
      if (!(error instanceof RequestError) || error.status >= 500) {
        setIssue('Save unconfirmed. Retry with the same request.')
        setRetry(attempt)
      } else {
        setIssue(error.message)
        if (error.status === 412) {
          if (command.type === 'edit') setStale(command.recipe)
          await query.refetch()
        }
      }
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  async function load(file: File) {
    setIssue('')
    setNotice('')
    if (file.size > 1024 * 1024) {
      setIssue('Choose a Family Hub recipe JSON file smaller than 1 MiB.')
      return
    }
    let document
    try {
      const contents = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      document = portableRecipe.parse(JSON.parse(contents))
    } catch {
      setIssue('This file is not a supported Family Hub recipe JSON export.')
      return
    }
    await run({ type: 'import', document })
  }
  async function logout() {
    try {
      await send('auth/logout', { method: 'POST' }, session)
      clear()
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) clear()
      else setIssue('Couldn’t sign out. Try again.')
    }
  }
  const recipes = query.data?.recipes ?? []
  return (
    <div className="cookbook">
      <div className="recipe-sync">
        <span role="status">
          {!query.online || query.isError
            ? 'Connection unavailable'
            : query.data
              ? 'Synced'
              : 'Connecting…'}
        </span>
        <button disabled={query.isFetching} onClick={() => void query.refetch()}>
          Refresh
        </button>
      </div>
      {issue && (
        <div role="alert" className="recipe-error">
          <p>{issue}</p>
          {retry && (
            <button
              disabled={busy || !query.online}
              onClick={() => void run(retry.command, retry.version, retry)}
            >
              Retry save
            </button>
          )}
          {stale && (
            <button
              disabled={busy}
              onClick={() => {
                setEditor({ recipe: stale })
                setStale(undefined)
                setIssue('Review your draft and save it as a new recipe.')
              }}
            >
              Keep draft as a copy
            </button>
          )}
          {!busy && (
            <button
              onClick={() => {
                setIssue('')
                setRetry(undefined)
                setStale(undefined)
              }}
            >
              Dismiss
            </button>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="recipe-notice">
          {notice}
        </p>
      )}
      {!query.data || query.masked ? (
        <>
          <h1>Recipes</h1>
          <p role="status">
            {query.isError || !query.online
              ? 'Reconnect to open the cookbook.'
              : 'Loading cookbook…'}
          </p>
        </>
      ) : editor ? (
        <RecipeEditor
          key={editor.record?.id ?? 'new'}
          initial={editor.recipe}
          newEntry={!editor.record}
          busy={locked}
          save={(recipe) =>
            void run(
              editor.record
                ? { type: 'edit', id: editor.record.id, recipe }
                : { type: 'create', recipe },
              editor.record?.version,
            )
          }
          cancel={() => {
            setEditor(undefined)
            setIssue('')
            setStale(undefined)
          }}
        />
      ) : entry ? (
        <RecipeDetail
          key={entry.id}
          entry={entry}
          session={session}
          run={run}
          clear={clear}
          locked={locked}
          lastTransfer={lastTransfer}
          startTransfer={() => {
            setLastTransfer(null)
            setNotice('')
            setIssue('')
          }}
          edit={() => {
            setEditor({ recipe: entry.recipe, record: entry })
            setNotice('')
            setIssue('')
          }}
        />
      ) : (
        <>
          <div className="cookbook-title">
            <div>
              <h1>Family cookbook</h1>
              {selected && <p>This recipe is no longer available.</p>}
            </div>
            <img src="/recipes.svg" alt="" width="170" height="121" />
          </div>
          {personal && (
            <div className="recipe-actions recipe-collection-actions">
              <button
                className="primary"
                disabled={locked}
                onClick={() => {
                  setEditor({ recipe: newRecipe() })
                  setNotice('')
                  setIssue('')
                }}
              >
                <Plus aria-hidden="true" />
                New recipe
              </button>
              <button
                disabled={locked}
                aria-expanded={importing}
                onClick={() => setImporting(!importing)}
              >
                Import JSON
              </button>
            </div>
          )}
          {importing && (
            <section className="recipe-sheet recipe-import" aria-label="Import recipe">
              <p>Choose a Family Hub recipe JSON export. Import creates an independent copy.</p>
              <label>
                Recipe JSON file
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={locked}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    if (file) void load(file)
                  }}
                />
              </label>
            </section>
          )}
          <Collection recipes={recipes} />
        </>
      )}
      <div className="recipe-profile">
        <strong>{session.name}</strong>
        <button onClick={() => void logout()}>Sign out</button>
      </div>
    </div>
  )
}

function Collection({ recipes }: { recipes: Recipe[] }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [tag, setTag] = useState('')
  const [favorite, setFavorite] = useState(false)
  const [sort, setSort] = useState('recent')
  const categories = [...new Set(recipes.map((row) => row.recipe.category).filter(Boolean))].sort()
  const tags = [...new Set(recipes.flatMap((row) => row.recipe.tags))].sort()
  const filtered = recipes.filter(
    ({ recipe }) =>
      (!category || recipe.category === category) &&
      (!tag || recipe.tags.includes(tag)) &&
      (!favorite || recipe.favorite) &&
      recipeMatches(recipe, search),
  )
  if (sort === 'title') filtered.sort((a, b) => a.recipe.title.localeCompare(b.recipe.title))
  if (sort === 'time')
    filtered.sort(
      (a, b) =>
        a.recipe.prepMinutes + a.recipe.cookMinutes - (b.recipe.prepMinutes + b.recipe.cookMinutes),
    )
  if (!recipes.length)
    return (
      <section className="recipe-sheet recipe-empty">
        <BookOpen aria-hidden="true" />
        <h2>The first page</h2>
        <p>Add a family recipe or import a saved copy.</p>
      </section>
    )
  return (
    <>
      <section aria-label="Find recipes" className="recipe-filters">
        <label className="recipe-search">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Search recipes"
            placeholder="Search recipes or ingredients"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          Category
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Tag
          <select aria-label="Filter by tag" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">All tags</option>
            {tags.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <label>
          Sort
          <select aria-label="Sort recipes" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Recently changed</option>
            <option value="title">Recipe title</option>
            <option value="time">Quickest</option>
          </select>
        </label>
        <button aria-pressed={favorite} onClick={() => setFavorite(!favorite)}>
          <Star aria-hidden="true" />
          Favorites
        </button>
      </section>
      {filtered.length === 0 ? (
        <p className="recipe-sheet recipe-empty">
          No recipes match.{' '}
          <button
            onClick={() => {
              setSearch('')
              setTag('')
              setCategory('')
              setFavorite(false)
            }}
          >
            Clear filters
          </button>
        </p>
      ) : (
        <ul className="recipe-collection">
          {filtered.map(({ id, recipe }) => (
            <li key={id}>
              <Link className="recipe-card" to={'/recipes?recipe=' + id}>
                <span className="recipe-kicker">
                  {recipe.category}
                  {recipe.favorite && <Star aria-label="Favorite" />}
                </span>
                <h2>{recipe.title}</h2>
                {recipe.description && <p>{recipe.description}</p>}
                <span className="recipe-card-foot">
                  <span>
                    <Clock3 aria-hidden="true" />
                    {recipe.prepMinutes + recipe.cookMinutes} min · Serves {recipe.servings}
                  </span>
                  <ArrowRight aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
