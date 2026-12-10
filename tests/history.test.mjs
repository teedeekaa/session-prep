import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeTicket } from '../app/study.mjs'

const load = name => readFile(new URL('../app/data/' + name + '.json', import.meta.url), 'utf8').then(JSON.parse)

test('history covers every syllabus topic orally and gives each section a quiz', async () => {
  const [history, practice] = await Promise.all([load('history'), load('history-practice')])
  assert.ok(practice.quiz.length >= 50)
  assert.equal(new Set(practice.quiz.map(item => item.id)).size, practice.quiz.length)
  for (const section of history.cards) {
    const quiz = practice.quiz.filter(item => item.section === section.id)
    assert.ok(quiz.length >= 5)
    for (const item of quiz) {
      assert.equal(item.options.length, 4)
      assert.equal(new Set(item.options).size, 4)
      assert.ok(item.options.includes(item.correct))
      assert.ok(item.explanation.trim())
    }
    const oral = practice.oral.filter(item => item.section === section.id)
    assert.equal(oral.length, section.answer[0].paragraphs.length)
    for (const [index, item] of oral.entries()) {
      assert.equal(item.topic, index + 1)
      assert.ok(item.question.endsWith('?'))
      assert.ok(item.answer.trim())
    }
  }
})

test('shuffling retains the four distinct options and can move the correct option', () => {
  const options = ['correct', 'b', 'c', 'd']
  const result = makeTicket(options, options.length, () => 0.99)
  assert.deepEqual(result, ['d', 'c', 'b', 'correct'])
  assert.deepEqual(options, ['correct', 'b', 'c', 'd'])
})
