import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

async function subject(id) {
  return JSON.parse(await readFile(new URL(`../app/data/${id}.json`, import.meta.url), 'utf8'))
}

test('all four subjects have distinctive cards and usable answer blocks', async () => {
  const expected = { analysis: 50, algebra: 38, english: 6, history: 6 }
  const ids = new Set()
  for (const [id, count] of Object.entries(expected)) {
    const data = await subject(id)
    assert.equal(data.id, id)
    assert.equal(data.cards.length, count)
    for (const card of data.cards) {
      assert.ok(card.question.trim())
      assert.ok(card.id.startsWith(id + '-'))
      assert.ok(!ids.has(card.id), card.id)
      ids.add(card.id)
      assert.ok(card.answer.length)
      for (const section of card.answer) {
        assert.ok(section.title.trim())
        assert.ok(section.paragraphs.length)
        assert.ok(section.paragraphs.every(paragraph => paragraph.trim()))
      }
    }
  }
})

test('mathematics has 88 short answers plus supporting material', async () => {
  for (const id of ['analysis', 'algebra']) {
    const data = await subject(id)
    for (const [index, card] of data.cards.entries()) {
      assert.equal(card.id, `${id}-${index + 1}`)
      assert.equal(card.answer[0].title, 'Краткий ответ')
      assert.ok(card.answer.length > 1, card.id)
    }
  }
  const analysis = await subject('analysis')
  assert.match(analysis.cards[45].question, /замены переменной/i)
  assert.match(analysis.cards[46].question, /по частям/i)
  const algebra = await subject('algebra')
  assert.match(algebra.cards[28].question, /Алгебра линейных операторов/)
  assert.match(algebra.cards[36].question, /Хаусдорфовы/)
})

test('English source texts and history practice prompts are preserved', async () => {
  const english = await subject('english')
  for (const card of english.cards.slice(0, 5)) {
    assert.ok(card.answer.some(section => section.title === 'Оригинал из учебника'))
    assert.ok(card.answer.some(section => section.title === 'Вопросы для тренировки'))
  }
  assert.match(english.cards[5].question, /My University/)
  const history = await subject('history')
  for (const card of history.cards) {
    assert.equal(card.prompts.length, 3)
    assert.ok(card.source.includes('с.'))
    assert.ok(card.answer.some(section => section.title === 'Темы раздела'))
  }
})
