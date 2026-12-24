import type { RecipeDraft } from '../src/contracts/recipes'
const id = (slot: number) => '00000000-0000-4000-8000-' + String(slot).padStart(12, '0')
export const eggs: RecipeDraft = {
  title: '番茄炒蛋 · Tomato and eggs',
  description: '家常菜 · A quick supper.',
  category: 'Dinner',
  tags: ['家常菜', 'Quick'],
  favorite: true,
  prepMinutes: 10,
  cookMinutes: 8,
  servings: 4,
  preparation: '先把鸡蛋打散。\nUse a ripe tomato.',
  variations: '葱花可以省略。\nAdd a pinch of sugar if needed.',
  ingredients: [
    { id: id(1), name: '鸡蛋', quantity: '2', unit: '个', notes: '室温', optional: false },
    { id: id(2), name: '番茄', quantity: '250', unit: 'g', notes: '切块', optional: false },
    { id: id(3), name: '生抽', quantity: '1.5', unit: '汤匙', notes: '', optional: false },
    { id: id(4), name: '水', quantity: '1/3', unit: 'cup', notes: '', optional: false },
    {
      id: id(5),
      name: 'Garlic',
      quantity: '2–3',
      unit: 'cloves',
      notes: 'Crushed',
      optional: false,
    },
    { id: id(6), name: '葱花', quantity: '适量', unit: '', notes: '撒在上面', optional: true },
  ],
  steps: [
    { id: id(10), text: '炒鸡蛋，盛出。\nScramble the eggs, then set aside.' },
    { id: id(11), text: 'Cook the tomatoes. Fold in the eggs.' },
  ],
}
export const pancakes: RecipeDraft = {
  ...eggs,
  title: 'Buttermilk pancakes',
  description: 'Sunday breakfast',
  category: 'Breakfast',
  tags: ['Weekend'],
  favorite: false,
  prepMinutes: 5,
  cookMinutes: 15,
  preparation: 'Warm the skillet.',
  variations: 'Add blueberries.',
  servings: 4,
  ingredients: [
    {
      id: id(12),
      name: 'Flour',
      quantity: '1½',
      unit: 'cup',
      notes: 'Spoon and level',
      optional: false,
    },
    { id: id(13), name: 'Buttermilk', quantity: '0.5', unit: 'cup', notes: '', optional: false },
    { id: id(14), name: 'Salt', quantity: 'to taste', unit: '', notes: '', optional: true },
  ],
  steps: [
    { id: id(15), text: 'Whisk the batter.' },
    { id: id(16), text: 'Flip when bubbles form.' },
  ],
}
