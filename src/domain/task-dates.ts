import type { TaskDraft, Task } from '../contracts/tasks'

const dayMs = 86400000
const atMidnight = (date: string) => new Date(date + 'T00:00:00Z')
export const shiftDate = (date: string, days: number) =>
  new Date(+atMidnight(date) + days * dayMs).toISOString().slice(0, 10)
export const daysBetween = (from: string, to: string) =>
  (+atMidnight(to) - +atMidnight(from)) / dayMs

export function householdDate(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (name: string) => parts.find((part) => part.type === name)?.value
  return get('year') + '-' + get('month') + '-' + get('day')
}

// UTC Date arithmetic here represents Gregorian dates, never elapsed local time.
type CalendarRule = Pick<TaskDraft, 'recurrence' | 'dueDate' | 'step' | 'untilDate'>
export function isSlot(rule: CalendarRule, slot: string) {
  if (!rule.recurrence) return slot === 'once'
  if (!rule.dueDate || slot < rule.dueDate || (rule.untilDate && slot > rule.untilDate))
    return false
  if (rule.recurrence === 'daily' || rule.recurrence === 'weekly') {
    return (
      daysBetween(rule.dueDate, slot) % (rule.step * (rule.recurrence === 'weekly' ? 7 : 1)) === 0
    )
  }
  const start = atMidnight(rule.dueDate)
  const next = atMidnight(slot)
  if (start.getUTCDate() !== next.getUTCDate()) return false
  const years = next.getUTCFullYear() - start.getUTCFullYear()
  if (rule.recurrence === 'yearly')
    return years % rule.step === 0 && start.getUTCMonth() === next.getUTCMonth()
  return (12 * years + next.getUTCMonth() - start.getUTCMonth()) % rule.step === 0
}

export function slotsIn(task: CalendarRule & Pick<Task, 'stopBefore'>, from: string, to: string) {
  if (!task.recurrence || !task.dueDate) return []
  const end = task.stopBefore && task.stopBefore < to ? task.stopBefore : to
  const slots: string[] = []
  for (let day = task.dueDate > from ? task.dueDate : from; day < end; day = shiftDate(day, 1)) {
    if (isSlot(task, day)) slots.push(day)
  }
  return slots
}

// The editor previews at most three real slots, scanning by interval rather than by day.
export function nextDates(rule: CalendarRule) {
  if (!rule.recurrence || !rule.dueDate) return []
  const start = atMidnight(rule.dueDate)
  const result: string[] = []
  for (let index = 0; index < 4800 && result.length < 3; index++) {
    const n = index * rule.step
    const candidate =
      rule.recurrence === 'daily' || rule.recurrence === 'weekly'
        ? new Date(+start + n * (rule.recurrence === 'weekly' ? 7 : 1) * dayMs)
        : new Date(
            Date.UTC(
              start.getUTCFullYear() + (rule.recurrence === 'yearly' ? n : 0),
              start.getUTCMonth() + (rule.recurrence === 'monthly' ? n : 0),
              start.getUTCDate(),
            ),
          )
    if (candidate.getUTCFullYear() > 9999) break
    const date = candidate.toISOString().slice(0, 10)
    if (rule.untilDate && date > rule.untilDate) break
    if (isSlot(rule, date)) result.push(date)
  }
  return result
}
