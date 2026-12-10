import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickTraining, makeTicket, createProgress, restoreProgress, englishText, setEnglishMode } from '../app/study.mjs'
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

test('English edits round trip independently and older backups still load', () => {
  const card = { id: 'english-1', answer: [
    { title: 'Пересказ · 14 предложений', paragraphs: ['Original.'] },
    { title: 'Перевод на русский', paragraphs: ['Перевод.'] },
    { title: 'Опорные слова', paragraphs: ['IT → data'] },
  ] }
  const catalog = [...subjects, { id: 'english', cards: [card, { id: 'english-2' }] }]
  const original = englishText(card, createProgress())
  const custom = { text: 'My version.\n\nAnother paragraph.', translation: 'Мой перевод.' }
  const recall = { cues: 'IT → files', text: 'Short retelling.', translation: 'Короткий пересказ.' }
  const paragraphs = [{ text: 'First.', translation: 'Первый.' }, { text: 'Second.', translation: 'Второй.' }]
  let edited = setEnglishMode(createProgress(), card, 'reading', custom)
  assert.deepEqual(englishText(card, edited), { reading: custom, recall: null, paragraphs: null })
  edited = setEnglishMode(edited, card, 'recall', recall)
  edited = setEnglishMode(edited, card, 'paragraphs', paragraphs)
  const restored = restoreProgress(JSON.stringify(edited), catalog)
  assert.deepEqual(englishText(card, restored), { reading: custom, recall, paragraphs })
  const translationOnly = setEnglishMode(restored, card, 'reading', { ...custom, translation: 'Новый перевод.' })
  assert.deepEqual(englishText(card, translationOnly).recall, recall)
  assert.deepEqual(englishText(card, setEnglishMode(restored, card, 'reading', { ...custom, text: 'Revised.' })),
    { reading: { ...custom, text: 'Revised.' }, recall: null, paragraphs: null })
  assert.deepEqual(englishText(card, setEnglishMode(restored, card, 'reset')), original)
  assert.deepEqual(restoreProgress('{"version":1,"marks":{},"sizes":{}}', catalog), createProgress())
  assert.throws(() => restoreProgress(JSON.stringify({ ...edited, english: { a: custom } }), catalog))
  assert.throws(() => setEnglishMode(restored, card, 'paragraphs', [{ text: 'First.', translation: '' }]))
  const legacy = { 'english-1': { retelling: 'Previous draft.', translation: 'Черновик.', cues: 'old cues' } }
  const migrated = restoreProgress(JSON.stringify({ ...edited, english: legacy }), catalog)
  assert.deepEqual(englishText(card, migrated), {
    reading: { text: 'Previous draft.', translation: 'Черновик.' }, recall: null, paragraphs: null,
  })
})
