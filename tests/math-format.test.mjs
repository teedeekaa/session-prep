import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mathSegments } from '../app/math-format.mjs'

test('standalone equations are separated while wording stays intact', () => {
  const paragraph = 'Табличные интегралы: ∫sin x dx=−cos x+C, ∫cos x dx=sin x+C. Формулы верны на ℝ.'
  const parts = mathSegments(paragraph)
  assert.equal(parts.map(part => part.text).join(' '), paragraph)
  assert.deepEqual(parts.filter(part => part.formula).map(part => part.text),
    ['∫sin x dx=−cos x+C,', '∫cos x dx=sin x+C.'])
})

test('explanatory text and decimal numbers stay intact', () => {
  const text = 'При n≥1 функция возрастает. Оценка равна 3,14.'
  assert.deepEqual(mathSegments(text), [{ text, formula: false }])
})
