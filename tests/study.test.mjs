import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickTraining, makeTicket, createProgress, restoreProgress } from '../app/study.mjs'
const cards = ['a', 'b', 'c'].map(id => ({ id }))
const subjects = [{ id: 'one', cards }, { id: 'two', cards: [{ id: 'd' }] }]

test('training includes new and repeat cards and excludes learned cards', () => {
  const marks = { a: 'learned', b: 'repeat' }
  assert.equal(pickTraining(cards, marks, null, () => 0).id, 'b')
  assert.equal(pickTraining(cards, marks, 'b', () => 0).id, 'c')
  assert.equal(pickTraining(cards.slice(0, 1), marks), null)
})

test('exam draws distinct questions from all cards', () => {
  assert.deepEqual(makeTicket(cards, 3, () => 0).map(card => card.id), ['a', 'b', 'c'])
  assert.throws(() => makeTicket(cards, 4), RangeError)
  assert.throws(() => makeTicket(cards, 0), RangeError)
})

test('backup round trip preserves statuses and subject ticket sizes', () => {
  const progress = createProgress()
  progress.marks = { a: 'learned', b: 'repeat' }
  progress.sizes = { one: 3, two: 1 }
  assert.deepEqual(restoreProgress(JSON.stringify(progress), subjects), progress)
  assert.throws(() => restoreProgress('{"version":1,"marks":{"a":"maybe"},"sizes":{}}', subjects))
  assert.throws(() => restoreProgress('{"version":1,"marks":{},"sizes":{"one":4}}', subjects))
  assert.throws(() => restoreProgress('{"version":1,"marks":{},"sizes":[]}', subjects))
})
