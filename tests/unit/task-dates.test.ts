import { expect, it } from 'vitest'
import { dateOnly, type Task } from '../../src/contracts/tasks'
import { householdDate, isSlot, nextDates, slotsIn } from '../../src/domain/task-dates'
const task: Task = {
  id: 'abc',
  version: 1,
  stopBefore: null,
  archivedAt: null,
  title: 'Task',
  notes: '',
  assigneeId: null,
  category: '',
  priority: 'normal',
  dueDate: '2024-01-31',
  recurrence: 'monthly',
  step: 1,
  untilDate: null,
}
it('skips missing month dates without drifting', () => {
  expect(slotsIn(task, '2024-02-01', '2024-04-01')).toEqual(['2024-03-31'])
  expect(nextDates(task)).toEqual(['2024-01-31', '2024-03-31', '2024-05-31'])
  expect(dateOnly.safeParse('2024-02-30').success).toBe(false)
})
it('aligns yearly leap days and bounds the series', () => {
  const leap = {
    ...task,
    recurrence: 'yearly' as const,
    dueDate: '2024-02-29',
    untilDate: '2032-02-29',
  }
  expect(nextDates(leap)).toEqual(['2024-02-29', '2028-02-29', '2032-02-29'])
  expect(slotsIn({ ...leap, stopBefore: '2028-02-29' }, '2028-02-28', '2028-03-01')).toEqual([])
})
it('keeps every other week aligned across Chicago spring and fall transitions', () => {
  const weekly = { ...task, recurrence: 'weekly' as const, dueDate: '2026-03-01', step: 2 }
  expect(slotsIn(weekly, '2026-03-07', '2026-04-01')).toEqual(['2026-03-15', '2026-03-29'])
  expect(isSlot(weekly, '2026-11-08')).toBe(true)
  for (const instant of ['2026-11-01T06:30:00Z', '2026-11-01T07:30:00Z'])
    expect(householdDate(new Date(instant), 'America/Chicago')).toBe('2026-11-01')
  const instant = new Date('2026-03-08T05:59:59Z')
  expect(householdDate(instant, 'America/Chicago')).toBe('2026-03-07')
  expect(householdDate(instant, 'Asia/Tokyo')).toBe('2026-03-08')
})
