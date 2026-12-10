import { createProgress, makeTicket, pickTraining, restoreProgress } from './study.mjs'
import { inlineMath, mathSegments, mathTokens } from './math-format.mjs'

const key = 'session-study-progress-v1'
const subjectIds = ['analysis', 'algebra', 'english', 'history']
const main = document.querySelector('main')
const footer = document.querySelector('footer')
const modes = { training: 'Тренировка', all: 'Все вопросы', exam: 'Экзамен' }
const labels = { learned: 'Выучено', repeat: 'Повторить', new: 'Новый вопрос' }
let subjects = []
let progress = createProgress()
let training = null
let exam = null

function element(tag, text = '', className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

function link(text, path, style = '') {
  const node = element('a', text, style)
  node.href = '#' + path
  return node
}

function button(text, action, style = 'primary') {
  const node = element('button', text, style)
  node.type = 'button'
  node.addEventListener('click', action)
  return node
}

function heading(text, back, label) {
  if (back) main.append(link('← ' + label, back, 'back'))
  const title = element('h1', text)
  title.tabIndex = -1
  main.append(title)
}

function status(card) {
  const mark = progress.marks[card.id] ?? 'new'
  return element('span', labels[mark], 'status ' + mark)
}

function save(next, message) {
  try {
    const saved = typeof next === 'function' ? localStorage.getItem(key) : null
    let updated = next
    if (typeof next === 'function') {
      let current = progress
      if (saved) {
        try { current = restoreProgress(saved, subjects) } catch { /* Use the last valid state. */ }
      }
      updated = next(current)
    }
    localStorage.setItem(key, JSON.stringify(updated))
    progress = updated
    return true
  } catch {
    message.textContent = 'Не удалось сохранить данные на устройстве.'
    return false
  }
}

function messageLine() {
  const message = element('p', '', 'notice')
  message.setAttribute('role', 'status')
  return message
}

function prompt(card) {
  const article = element('article', '', 'sheet')
  article.append(element('h2', card.question))
  if (card.prompts) {
    const list = element('ul')
    for (const text of card.prompts) list.append(element('li', text))
    article.append(list)
  }
  return article
}

function answer(card) {
  const content = element('div', '', 'answer')
  content.tabIndex = -1
  if (card.source) content.append(element('p', card.source, 'quiet'))
  const math = card.id.startsWith('analysis-') || card.id.startsWith('algebra-')
  for (const section of card.answer) {
    const group = element('section', '', section.title === 'Краткий ответ' ? 'answer-summary' : 'answer-detail')
    group.append(element('h3', section.title))
    for (const paragraph of section.paragraphs) {
      const parts = math ? mathSegments(paragraph) : [{ text: paragraph, formula: false }]
      for (const part of parts) {
        const block = element('p', '', part.formula ? 'formula' : '')
        if (part.formula) {
          block.tabIndex = 0
          appendMath(block, part.text)
        } else if (math) {
          for (const inline of inlineMath(part.text)) {
            if (inline.formula) {
              const label = element('span', '', 'formula-inline')
              appendMath(label, inline.text)
              block.append(label)
            } else block.append(inline.text)
          }
        } else block.textContent = part.text
        group.append(block)
      }
    }
    content.append(group)
  }
  return content
}

function appendMath(target, text) {
  for (const token of mathTokens(text)) {
    if (token.kind) target.append(element('span', token.text, 'math-' + token.kind))
    else target.append(token.text)
  }
}

function home() {
  heading('Подготовка к сессии')
  const grid = element('div', '', 'subjects')
  for (const subject of subjects) {
    const entry = link('', subject.id, 'subject ' + subject.id)
    const count = subject.cards.filter(card => progress.marks[card.id] === 'learned').length
    const meter = element('progress')
    meter.max = subject.cards.length
    meter.value = count
    meter.setAttribute('aria-label', 'Выучено')
    entry.append(element('strong', subject.title), meter,
      element('span', `Выучено ${count} из ${subject.cards.length}`, 'quiet'))
    grid.append(entry)
  }
  main.append(grid)
}

function all(subject, selected) {
  const card = subject.cards.find(item => item.id === selected)
  if (card) {
    heading(modes.all, subject.id + '/all', 'К списку')
    const article = prompt(card)
    article.append(status(card), answer(card))
    main.append(article)
    return
  }
  const list = element('ul', '', 'index')
  for (const item of subject.cards) {
    const row = element('li')
    const entry = link('', subject.id + '/all/' + item.id)
    entry.append(element('span', item.question), status(item))
    row.append(entry)
    list.append(row)
  }
  main.append(list)
  for (const note of subject.notes ?? []) main.append(element('p', note, 'quiet'))
}

function train(subject) {
  if (training?.id !== subject.id) {
    training = { id: subject.id, card: pickTraining(subject.cards, progress.marks), revealed: false }
  }
  const { card, revealed } = training
  if (!card) {
    main.append(element('p', 'Все карточки выучены.', 'sheet'),
      link(modes.all, subject.id + '/all', 'secondary'))
    return
  }
  const article = prompt(card)
  const panel = element('div', '', 'training-panel')
  const actions = element('div', '', 'training-actions')
  const message = messageLine()
  article.append(status(card))
  if (revealed) {
    article.append(answer(card))
    for (const [label, value] of [['Повторить', 'repeat'], ['Выучил', 'learned']]) {
      actions.append(button(label, () => {
        const next = current => ({ ...current, marks: { ...current.marks, [card.id]: value } })
        if (!save(next, message)) return
        training.card = pickTraining(subject.cards, progress.marks, card.id)
        training.revealed = false
        render()
      }, 'secondary'))
    }
  } else {
    actions.append(button('Показать ответ', () => {
      training.revealed = true
      render(false)
      main.querySelector('.answer').focus()
    }))
  }
  panel.append(actions, message)
  main.append(article, panel)
}

function examScreen(subject) {
  if (exam?.id !== subject.id) {
    const form = element('form', '', 'sheet')
    const label = element('label', 'Вопросов в билете')
    const input = element('input')
    input.id = 'ticket-size'
    input.type = 'number'
    input.inputMode = 'numeric'
    input.required = true
    input.min = 1
    input.max = subject.cards.length
    input.value = progress.sizes[subject.id] ?? Math.min(3, subject.cards.length)
    label.htmlFor = input.id
    const start = element('button', 'Начать экзамен', 'primary')
    start.type = 'submit'
    const message = messageLine()
    form.append(label, input, element('p', `От 1 до ${subject.cards.length}`, 'quiet'), start, message)
    form.addEventListener('submit', event => {
      event.preventDefault()
      const size = input.valueAsNumber
      if (!input.reportValidity()) return
      const next = current => ({ ...current, sizes: { ...current.sizes, [subject.id]: size } })
      if (!save(next, message)) return
      exam = { id: subject.id, cards: makeTicket(subject.cards, size), finished: false }
      render()
    })
    main.append(form)
    return
  }
  const list = element('ol', '', 'ticket')
  for (const card of exam.cards) {
    const item = element('li')
    const article = prompt(card)
    if (exam.finished) article.append(answer(card))
    item.append(article)
    list.append(item)
  }
  main.append(list)
  if (exam.finished) main.append(button('Новый билет', () => { exam = null; render() }, 'secondary'))
  else main.append(button('Завершить билет', () => { exam.finished = true; render() }))
}

function backup() {
  heading('Резервная копия', 'home', 'Предметы')
  const panel = element('div', '', 'sheet')
  const message = messageLine()
  const filename = 'session-progress.json'
  const picker = element('input')
  picker.type = 'file'
  picker.accept = '.json,application/json'
  picker.hidden = true
  picker.addEventListener('change', async () => {
    const file = picker.files[0]
    if (!file) return
    try {
      const next = restoreProgress(await file.text(), subjects)
      if (confirm('Заменить текущий прогресс данными из этой копии?') && save(next, message)) {
        exam = null
        message.textContent = 'Прогресс восстановлен.'
      }
    } catch {
      message.textContent = 'Не удалось прочитать копию. Текущий прогресс сохранён.'
    } finally {
      picker.value = ''
    }
  })
  const actions = element('div', '', 'actions')
  actions.append(button('Сохранить копию', async () => {
    const file = new File([JSON.stringify(progress, null, 2)], filename, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        return
      } catch (error) {
        if (error.name === 'AbortError') return
      }
    }
    const url = URL.createObjectURL(file)
    const download = element('a')
    download.href = url
    download.download = filename
    document.body.append(download)
    download.click()
    download.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }), button('Восстановить из файла', () => picker.click(), 'secondary'))
  panel.append(element('p', 'Копия содержит отметки и размеры билетов. Восстановление заменит текущий прогресс.'),
    actions, picker, message)
  main.append(panel)
}

function render(resetScroll = true) {
  const [id, mode, card] = location.hash.slice(1).split('/')
  const subject = subjects.find(item => item.id === id)
  if (mode !== 'training') training = null
  if (mode !== 'exam') exam = null
  main.replaceChildren()
  if (id === 'backup') backup()
  else if (!subject) home()
  else if (mode === 'all' && subject.cards.some(item => item.id === card)) all(subject, card)
  else if (Object.hasOwn(modes, mode)) {
    heading(modes[mode], id, subject.title)
    if (mode === 'all') all(subject)
    if (mode === 'training') train(subject)
    if (mode === 'exam') examScreen(subject)
  } else {
    heading(subject.title, 'home', 'Предметы')
    const menu = element('nav', '', 'menu')
    menu.setAttribute('aria-label', 'Режимы подготовки')
    for (const [path, title] of Object.entries(modes)) {
      menu.append(link(title, id + '/' + path, path === 'training' ? 'primary' : 'secondary'))
    }
    main.append(menu)
  }
  if (resetScroll) {
    window.scrollTo(0, 0)
    main.querySelector('h1')?.focus({ preventScroll: true })
  }
}

async function prepareOffline() {
  if (!('serviceWorker' in navigator)) {
    footer.textContent = 'Для автономного режима открой приложение по HTTPS.'
    return
  }
  try {
    const registration = await navigator.serviceWorker.register('./sw.js')
    footer.textContent = 'Сохраняем материалы для работы без интернета…'
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) {
        footer.textContent = 'Не удалось сохранить материалы для офлайн-работы.'
      }
    })
    await navigator.serviceWorker.ready
    footer.textContent = 'Материалы доступны без интернета.'
  } catch {
    footer.textContent = 'Не удалось сохранить материалы для офлайн-работы.'
  }
}

async function start() {
  try {
    subjects = await Promise.all(subjectIds.map(async id => {
      const result = await fetch(new URL(`./data/${id}.json`, import.meta.url))
      if (!result.ok) throw new Error('Материалы недоступны')
      return result.json()
    }))
  } catch {
    main.replaceChildren(element('h1', 'Материалы не загрузились'),
      button('Попробовать ещё раз', () => location.reload()))
    return
  }
  try {
    const saved = localStorage.getItem(key)
    if (saved) progress = restoreProgress(saved, subjects)
  } catch {
    const warning = messageLine()
    warning.textContent = 'Не удалось прочитать сохранённый прогресс.'
    main.before(warning)
  }
  window.addEventListener('hashchange', () => render())
  render()
  prepareOffline()
}

start()
