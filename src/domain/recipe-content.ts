import type { RecipeDraft, Ingredient } from '../contracts/recipes'
import { scaleAmount } from './recipe-amounts'

export function ingredientAmount(row: Ingredient, base: number, target: number) {
  return scaleAmount(row.quantity, base, target)
}
export const normalizeRecipeText = (value: string) => value.normalize('NFC').toLowerCase().trim()
export function recipeMatches(recipe: RecipeDraft, search: string) {
  const terms = normalizeRecipeText(search).split(/\s+/).filter(Boolean)
  const haystack = normalizeRecipeText(
    [
      recipe.title,
      recipe.description,
      recipe.category,
      ...recipe.tags,
      ...recipe.ingredients.map((row) => row.name),
    ].join('\n'),
  )
  return terms.every((term) => haystack.includes(term))
}

const escape = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\`*_[\]#|~]/g, '\\$&')
const paragraph = (value: string) => escape(value).replace(/\r\n?/g, '\n')
const nested = (value: string) => paragraph(value).replace(/\n/g, '\n   ')
export function markdownRecipe(recipe: RecipeDraft) {
  const {
    title,
    description,
    category,
    tags,
    servings,
    prepMinutes,
    cookMinutes,
    ingredients,
    steps,
    preparation,
    variations,
    favorite,
  } = recipe
  return [
    '# ' + paragraph(title),
    '',
    paragraph(description),
    '',
    [
      'Serves ' + servings,
      'Prep ' + prepMinutes + ' min',
      'Cook ' + cookMinutes + ' min',
      category ? paragraph(category) : '',
      favorite ? 'Favorite' : '',
    ]
      .filter(Boolean)
      .join(' · '),
    ...(tags.length ? ['', 'Tags · ' + tags.map(paragraph).join(', ')] : []),
    '',
    '## Ingredients',
    '',
    ...ingredients.map(
      (row) =>
        '- ' +
        nested([row.quantity, row.unit, row.name].filter(Boolean).join(' ')) +
        (row.optional ? ' (optional)' : '') +
        (row.notes ? ' · ' + nested(row.notes) : ''),
    ),
    '',
    '## Instructions',
    '',
    ...steps.map((step, index) => String(index + 1) + '. ' + nested(step.text)),
    ...(preparation ? ['', '## Preparation notes', '', paragraph(preparation)] : []),
    ...(variations ? ['', '## Substitutions and variations', '', paragraph(variations)] : []),
    '',
  ].join('\n')
}
