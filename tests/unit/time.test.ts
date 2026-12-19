import { expect, it } from 'vitest'
import { householdTime } from '../../src/web/app/time'
import { health } from '../../src/contracts/health'

it('uses Chicago calendar days even after UTC midnight', () => {
  const result = householdTime(new Date('2026-06-03T01:00:00Z'))
  expect(result.day).toBe('Tuesday, June 2')
  expect(result.greeting).toBe('Good evening')
})
it.each([
  ['2026-03-08T07:59:00Z', '1:59 AM'],
  ['2026-03-08T08:00:00Z', '3:00 AM'],
  ['2026-11-01T06:30:00Z', '1:30 AM'],
  ['2026-11-01T07:30:00Z', '1:30 AM'],
])('formats the daylight saving transition at %s', (instant, time) => {
  expect(householdTime(new Date(instant)).time.replace(/\s/g, ' ')).toBe(time)
})
it('rejects unexpected fields on the public probe', () => {
  expect(health.safeParse({ status: 'ready', name: 'private' }).success).toBe(false)
})
