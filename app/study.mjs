export function pickTraining(cards, marks, previous = null, random = Math.random) {
  const eligible = cards.filter(card => marks[card.id] !== 'learned')
  if (eligible.length === 0) return null
  const pool = eligible.length > 1 ? eligible.filter(card => card.id !== previous) : eligible
  return pool[Math.floor(random() * pool.length)]
}

export function makeTicket(cards, size, random = Math.random) {
  if (!Number.isInteger(size) || size < 1 || size > cards.length) {
    throw new RangeError('Недопустимое число вопросов')
  }
  const pool = [...cards]
  return Array.from({ length: size }, () =>
    pool.splice(Math.floor(random() * pool.length), 1)[0])
}

export function createProgress() {
  return { version: 1, marks: {}, sizes: {}, english: {} }
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function validateFields(value, fields) {
  if (!record(value) || !fields.every(field => typeof value[field] === 'string' && value[field].trim())) {
    throw new Error('Заполни все поля.')
  }
  return Object.fromEntries(fields.map(field => [field, value[field].trim()]))
}

function validateParagraphs(value) {
  if (!Array.isArray(value) || value.length === 0) throw new Error('Добавь хотя бы один абзац.')
  return value.map(paragraph => validateFields(paragraph, ['text', 'translation']))
}

export function englishText(card, progress) {
  if (Object.hasOwn(progress.english, card.id)) return progress.english[card.id]
  const section = name => card.answer.find(item => item.title.startsWith(name))?.paragraphs ?? []
  const retelling = section('Пересказ')
  const texts = retelling.length ? retelling : section('Устный топик')
  const translations = section('Перевод на русский')
  const reading = { text: texts.join('\n\n'), translation: translations.join('\n\n') }
  return {
    reading,
    recall: { ...reading, cues: section('Опорные слова').join('\n\n') },
    paragraphs: texts.length === translations.length
      ? texts.map((text, i) => ({ text, translation: translations[i] })) : null,
  }
}

export function setEnglishMode(progress, card, mode, value) {
  const english = { ...progress.english }
  if (mode === 'reset') {
    delete english[card.id]
    return { ...progress, english }
  }
  const topic = { ...englishText(card, progress) }
  if (mode === 'reading') {
    const reading = validateFields(value, ['text', 'translation'])
    if (reading.text !== topic.reading.text) {
      topic.recall = null
      topic.paragraphs = null
    }
    topic.reading = reading
  } else if (mode === 'recall') topic.recall = validateFields(value, ['cues', 'text', 'translation'])
  else if (mode === 'paragraphs') topic.paragraphs = validateParagraphs(value)
  else throw new Error('Неизвестный режим английского.')
  english[card.id] = topic
  return { ...progress, english }
}

export function restoreProgress(json, subjects) {
  const progress = JSON.parse(json)
  if (!record(progress) || progress.version !== 1 || !record(progress.marks) || !record(progress.sizes)) {
    throw new Error('Формат резервной копии не поддерживается')
  }
  const cardIds = new Set(subjects.flatMap(subject => subject.cards.map(card => card.id)))
  const lengths = new Map(subjects.map(subject => [subject.id, subject.cards.length]))
  for (const [id, status] of Object.entries(progress.marks)) {
    if (!cardIds.has(id) || !['learned', 'repeat'].includes(status)) {
      throw new Error('В копии есть неизвестная карточка или отметка')
    }
  }
  for (const [id, size] of Object.entries(progress.sizes)) {
    if (!lengths.has(id) || !Number.isInteger(size) || size < 1 || size > lengths.get(id)) {
      throw new Error('В копии есть недопустимый размер билета')
    }
  }
  const edits = Object.hasOwn(progress, 'english') ? progress.english : {}
  if (!record(edits)) throw new Error('Формат английских материалов не поддерживается')
  const englishIds = new Set(subjects.find(subject => subject.id === 'english')?.cards.map(card => card.id) ?? [])
  const english = {}
  for (const [id, value] of Object.entries(edits)) {
    if (!englishIds.has(id)) throw new Error('В копии есть неизвестная английская тема')
    if (record(value) && Object.hasOwn(value, 'retelling') && !Object.hasOwn(value, 'reading')) {
      const old = validateFields(value, ['retelling', 'translation', 'cues'])
      english[id] = { reading: { text: old.retelling, translation: old.translation }, recall: null, paragraphs: null }
    } else {
      if (!record(value)) throw new Error('Неверный формат английской темы.')
      english[id] = {
        reading: validateFields(value.reading, ['text', 'translation']),
        recall: value.recall === null ? null : validateFields(value.recall, ['cues', 'text', 'translation']),
        paragraphs: value.paragraphs === null ? null : validateParagraphs(value.paragraphs),
      }
    }
  }
  return { version: 1, marks: progress.marks, sizes: progress.sizes, english }
}
