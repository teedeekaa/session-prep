import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mathSegments, mathTokens, inlineMath } from '../app/math-format.mjs'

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

test('formulas distinguish functions, relations, numbers and variables without changing notation', () => {
  const formula = 'f(x)=sin x+√(1−x²), x∈ℝ'
  const tokens = mathTokens(formula)
  assert.equal(tokens.map(token => token.text).join(''), formula)
  for (const [text, kind] of [['sin', 'function'], ['√', 'function'], ['=', 'relation'], ['1', 'number'], ['x²', 'variable']]) {
    assert.ok(tokens.some(token => token.text === text && token.kind === kind))
  }
})

test('compact inline relations are highlighted without treating regular prose as math', () => {
  const paragraph = 'При n≥1 и x=0 ответ известен.'
  const parts = inlineMath(paragraph)
  assert.equal(parts.map(part => part.text).join(''), paragraph)
  assert.deepEqual(parts.filter(part => part.formula).map(part => part.text), ['n≥1', 'x=0'])
})
