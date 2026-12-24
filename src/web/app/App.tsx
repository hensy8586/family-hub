import { CalendarSummary } from './CalendarSummary'
import { TaskSummary } from './TaskSummary'
import { ShoppingSummary } from './ShoppingSummary'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckSquare,
  House,
  Moon,
  ShoppingBasket,
  Sun,
  X,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { health } from '../../contracts/health'
import { householdTime } from './time'

const Calendar = lazy(() => import('../features/calendar/Calendar'))
const Tasks = lazy(() => import('../features/tasks/Tasks'))
const Groceries = lazy(() => import('../features/groceries/Groceries'))
const spaces = [
  {
    path: 'groceries',
    name: 'Groceries',
    icon: ShoppingBasket,
    description: 'Shared shopping lists will live here.',
  },
  {
    path: 'tasks',
    name: 'Tasks',
    icon: CheckSquare,
    description: 'Household tasks and recurring to-dos will live here.',
  },
  {
    path: 'calendar',
    name: 'Calendar',
    icon: CalendarDays,
    description: 'Family events and important dates will live here.',
  },
  {
    path: 'recipes',
    name: 'Recipes',
    icon: BookOpen,
    description: 'Your family cookbook will live here.',
  },
]
const navigation = [{ path: '', name: 'Home', icon: House }, ...spaces]

function Connection() {
  const dialog = useRef<HTMLDialogElement>(null)
  const query = useQuery({
    queryKey: ['health'],
    retry: false,
    refetchOnWindowFocus: 'always',
    queryFn: async ({ signal }) => {
      const res = await fetch('/api/health', { signal })
      if (!res.ok) throw new Error('Service unavailable')
      return health.parse(await res.json())
    },
  })
  const state = query.isFetching ? 'Checking' : query.isSuccess ? 'Connected' : 'Unavailable'
  const [expanded, setExpanded] = useState(false)
  const details = (
    <>
      {' '}
      <h2 id="status-title">Local preview</h2>
      <p role="status">
        {query.isFetching
          ? 'Checking the local service…'
          : query.isSuccess
            ? 'The local API and database are connected.'
            : 'Couldn’t reach the local API or database. Check the development server and local migrations.'}
      </p>
      <p>Explore the layout and shared shopping lists with synthetic data only.</p>
      <button className="primary" disabled={query.isFetching} onClick={() => void query.refetch()}>
        Check again
      </button>
    </>
  )
  if (
    typeof HTMLDialogElement === 'undefined' ||
    typeof HTMLDialogElement.prototype.showModal !== 'function'
  ) {
    return (
      <footer className="inline-status">
        <button
          className="status"
          data-status={state}
          aria-expanded={expanded}
          aria-controls="connection"
          onClick={() => setExpanded(!expanded)}
        >
          <span /> Local preview · {state}
        </button>
        <section id="connection" hidden={!expanded} aria-labelledby="status-title">
          {details}
        </section>
      </footer>
    )
  }
  return (
    <footer>
      <button
        className="status"
        data-status={state}
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        aria-live="polite"
      >
        <span /> Local preview · {state}
      </button>
      <dialog ref={dialog} aria-labelledby="status-title">
        <form method="dialog">
          <button className="round" aria-label="Close">
            <X aria-hidden="true" />
          </button>
        </form>
        {details}
      </dialog>
    </footer>
  )
}

function Welcome() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const id = window.setInterval(refresh, 10000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const { day, time, greeting } = householdTime(now)
  return (
    <section className="welcome">
      <img src="/hills.svg" alt="" />
      <div>
        <p className="date">{day}</p>
        <h1>{greeting}</h1>
        <time dateTime={now.toISOString()}>{time}</time>
      </div>
    </section>
  )
}

function Home() {
  return (
    <>
      <Welcome />
      <ShoppingSummary />
      <TaskSummary />
      <CalendarSummary />
      <h2 className="section-title">Your spaces</h2>
      <div className="spaces">
        {spaces.map(({ path, name }) => (
          <Link key={path} to={'/' + path} className={'space ' + path}>
            <img src={'/' + path + '.svg'} alt="" width="210" height="150" />
            <span>
              {name}
              <ArrowRight aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </>
  )
}

export function App() {
  const [night, setNight] = useState(false)
  const { pathname } = useLocation()
  const heading = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)
  const pathKey = pathname.toLowerCase().replace(/^\/|\/$/g, '')
  const current = navigation.find((item) => item.path === pathKey)
  useEffect(() => {
    document.title = (current?.name ?? 'Page missing') + ' · Family Hub'
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [pathname, current])
  return (
    <div className="shell" data-theme={night ? 'night' : 'day'}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header>
        <div className="bar">
          <Link className="brand" to="/">
            <img src="/mark.svg" width="38" height="38" alt="" />
            Family Hub
          </Link>
          <nav aria-label="Main">
            {navigation.map(({ path, name, icon: Icon }) => (
              <NavLink key={path} to={'/' + path} end>
                <Icon aria-hidden="true" />
                {name}
              </NavLink>
            ))}
          </nav>
          <button
            className="round"
            aria-label={night ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setNight(!night)}
          >
            {night ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
        </div>
      </header>
      <main id="content" tabIndex={-1} ref={heading}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route
            path="/groceries"
            element={
              <Suspense fallback={<p role="status">Opening lists…</p>}>
                <Groceries />
              </Suspense>
            }
          />
          <Route
            path="/tasks"
            element={
              <Suspense fallback={<p role="status">Opening tasks…</p>}>
                <Tasks />
              </Suspense>
            }
          />
          <Route
            path="/calendar"
            element={
              <Suspense fallback={<p role="status">Opening calendar…</p>}>
                <Calendar />
              </Suspense>
            }
          />
          {spaces
            .filter(
              (space) =>
                space.path !== 'groceries' && space.path !== 'tasks' && space.path !== 'calendar',
            )
            .map(({ path, name, description }) => (
              <Route
                path={'/' + path}
                key={path}
                element={
                  <section className={'preview ' + path}>
                    <img src={'/' + path + '.svg'} width="210" height="150" alt="" />
                    <h1>{name}</h1>
                    <p>{description}</p>
                    <BackHome />
                  </section>
                }
              />
            ))}
          <Route
            path="*"
            element={
              <section className="preview">
                <h1>Page not found</h1>
                <BackHome />
              </section>
            }
          />
        </Routes>
      </main>
      <Connection />
    </div>
  )
}

function BackHome() {
  return (
    <Link className="primary" to="/">
      <ArrowLeft aria-hidden="true" />
      Back home
    </Link>
  )
}
