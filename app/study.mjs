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
  return { version: 1, marks: {}, sizes: {} }
}

export function restoreProgress(json, subjects) {
  const progress = JSON.parse(json)
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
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
  return { version: 1, marks: progress.marks, sizes: progress.sizes }
}
