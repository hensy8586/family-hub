import { expect, it } from 'vitest'
import { scaleAmount, validAmount } from '../../src/domain/recipe-amounts'
import { recipeMatches, markdownRecipe } from '../../src/domain/recipe-content'
import { eggs, pancakes } from '../recipe-fixtures'

it.each([
  ['250', 4, 6, '375'],
  ['1.5', 4, 6, '2¼'],
  ['1/3', 4, 6, '½'],
  ['2–3', 4, 6, '3–4½'],
  ['1½', 4, 6, '2¼'],
  ['1 1/2', 4, 6, '2¼'],
  ['0.5', 4, 6, '¾'],
  ['适量', 4, 6, '适量'],
  ['to taste', 4, 6, 'to taste'],
  ['0.1', 3, 1, '1/30'],
  ['.25', 2, 1, '⅛'],
  ['1/2–¾', 2, 4, '1–1½'],
  ['0', 4, 6, '0'],
  ['01.500', 4, 4, '01.500'],
] as const)('scales %s from %i to %i as %s', (source, base, target, result) =>
  expect(scaleAmount(source, base, target)).toBe(result),
)
it('retains the source across repeated changes and catches malformed fractions and ranges', () => {
  const source = '1/3'
  expect([7, 1, 6, 4, 6].map((target) => scaleAmount(source, 4, target))).toEqual([
    '7/12',
    '1/12',
    '½',
    '1/3',
    '½',
  ])
  expect(validAmount('1/0')).toBe(false)
  expect(validAmount('1/0–2')).toBe(false)
  expect(validAmount('3–1')).toBe(false)
  expect(validAmount('a heaped spoon')).toBe(true)
})
it('finds mixed-language lines and writes readable Markdown with notes and escaped markup', () => {
  expect(recipeMatches(eggs, '番茄 dinner')).toBe(true)
  expect(recipeMatches(eggs, '葱花')).toBe(true)
  expect(recipeMatches(pancakes, 'BLUEBERRIES')).toBe(false)
  const markdown = markdownRecipe({ ...eggs, description: '<img src=x>' })
  for (const text of [
    '番茄炒蛋',
    '1/3 cup 水',
    '适量 葱花 (optional)',
    '室温',
    '&lt;img src=x&gt;',
    '先把鸡蛋',
    '盛出',
    '葱花可以省略',
  ])
    expect(markdown).toContain(text)
})
