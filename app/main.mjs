import { createProgress, englishText, makeTicket, pickTraining, restoreProgress, setEnglishMode } from './study.mjs'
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
let historyPractice = null
let historyQuiz = null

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
    if (subject.id === 'history') {
      entry.append(element('strong', subject.title),
        element('span', `${historyPractice.quiz.length} тестовый вопрос · ${historyPractice.oral.length} устных карточек`, 'quiet'))
      grid.append(entry)
      continue
    }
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
      if (confirm('Заменить текущий прогресс и свои английские тексты данными из копии?') && save(next, message)) {
        exam = null
        message.textContent = 'Копия восстановлена.'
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
  panel.append(element('p', 'Копия содержит отметки, размеры билетов и твои варианты английских текстов. Восстановление заменит текущие данные.'),
    actions, picker, message)
  main.append(panel)
}

const englishModes = {
  read: 'Чтение полного текста',
  recall: 'Пересказ по опорам',
  paragraphs: 'Повторение по абзацам',
}
const englishFields = { text: 'Текст', translation: 'Перевод', cues: 'Опорные слова' }
const updateNotice = 'После изменения основного текста опоры и абзацы нужно заполнить заново вручную.'

const englishPrompt = `Подготовь материалы для устного пересказа английского текста. Сохрани ключевые факты, имена и числа. Используй простые английские фразы, которые легко произнести. Не добавляй сведений, которых нет в исходнике.

Верни семь подписанных блоков:
1. Основной текст. Напиши связный пересказ по-английски и раздели его на смысловые абзацы. Если я прислал готовый пересказ, сохрани его формулировки.
2. Перевод основного текста. Переведи блок 1 на русский, сохрани порядок абзацев.
3. Опорные слова. Перечисли короткие английские слова и фразы из блока 1 в порядке рассказа. Соедини их стрелками.
4. Пересказ по опорам. Напиши короткий связный английский пересказ по опорам из блока 3.
5. Перевод пересказа по опорам. Переведи блок 4 на русский.
6. Пересказы абзацев. Для каждого абзаца блока 1 напиши короткий английский пересказ. Сохрани порядок и отделяй абзацы пустой строкой.
7. Перевод абзацев. Переведи каждый пересказ из блока 6 на русский. Сохрани количество и порядок абзацев и отделяй их пустой строкой.

Мой исходный текст или готовый пересказ:
[Вставь сюда текст и укажи, исходник это или готовый пересказ]`

function englishGuide(subject) {
  heading('Подготовить свой вариант', 'english', 'Английский')
  const panel = element('section', '', 'sheet english-editor english-guide')
  panel.append(element('p', 'Шаблон поможет получить из одного текста пересказ, переводы, опорные слова и материал для повторения по абзацам. Готовые блоки можно вставить в редакторы темы.'))
  const promptLabel = element('label', 'Шаблон для нейросети')
  const template = element('textarea')
  template.id = 'english-prompt'
  template.value = englishPrompt
  template.readOnly = true
  template.rows = 7
  promptLabel.htmlFor = template.id
  const message = messageLine()
  panel.append(promptLabel, template, button('Скопировать шаблон', async () => {
    try {
      await navigator.clipboard.writeText(englishPrompt)
      message.textContent = 'Шаблон скопирован.'
    } catch {
      template.focus()
      template.select()
      message.textContent = 'Шаблон выделен. Выбери «Скопировать».'
    }
  }), message)
  const steps = element('ol')
  for (const step of [
    'Вставь шаблон в чат с нейросетью. В конце замени подсказку своим исходным текстом или готовым пересказом и отправь сообщение.',
    'Выбери тему ниже. Сначала сохрани основной текст и перевод, затем заполни опоры и абзацы. При изменении основного текста эти два режима нужно заполнить заново.',
  ]) steps.append(element('li', step))
  const label = element('label', 'Тема')
  const picker = element('select')
  picker.id = 'english-guide-topic'
  label.htmlFor = picker.id
  for (const topic of subject.cards) {
    const option = element('option', topic.question)
    option.value = topic.id
    picker.append(option)
  }
  const editors = element('ol', '', 'english-guide-editors')
  const links = [
    ['read', 'В «Текст» вставь блок 1, в «Перевод» — блок 2.'],
    ['recall', 'В «Опорные слова» вставь блок 3, в «Пересказ по этим опорам» — блок 4, в «Перевод» — блок 5.'],
    ['paragraphs', 'В «Текст» вставь блок 6, в «Перевод» — блок 7. Сохрани пустые строки между абзацами.'],
  ].map(([mode, description]) => {
    const item = element('li')
    const entry = link(englishModes[mode], 'english/' + mode + '/' + picker.value + '/edit')
    item.append(entry, element('p', description))
    editors.append(item)
    return { entry, mode }
  })
  picker.addEventListener('change', () => {
    for (const { entry, mode } of links) entry.href = '#english/' + mode + '/' + picker.value + '/edit'
  })
  panel.append(steps, label, picker, editors, element('p', 'Готовые тексты сохраняются на этом устройстве.', 'quiet'))
  main.append(panel)
}

function englishSection(title, text, collapsed = false) {
  const section = element(collapsed ? 'details' : 'section', '', 'english-section')
  section.append(element(collapsed ? 'summary' : 'h2', title))
  for (const paragraph of text.split(/\n\s*\n/)) section.append(element('p', paragraph))
  return section
}

function englishEditor(card, mode, topic, path) {
  const form = element('form', '', 'sheet english-editor')
  const message = messageLine()
  const section = mode === 'read' ? 'reading' : mode
  const isParagraphs = section === 'paragraphs'
  const values = isParagraphs
    ? { text: topic.paragraphs?.map(item => item.text).join('\n\n') ?? '',
        translation: topic.paragraphs?.map(item => item.translation).join('\n\n') ?? '' }
    : topic[section] ?? {}
  const fields = section === 'recall' ? ['cues', 'text', 'translation'] : ['text', 'translation']
  const inputs = {}
  if (section === 'reading') form.append(element('p', updateNotice, 'english-warning'))
  if (isParagraphs) form.append(element('p', 'Разделяй абзацы пустой строкой. В тексте и переводе укажи одинаковое число абзацев в одном порядке.'))
  for (const field of fields) {
    const title = field === 'text' && section === 'recall' ? 'Пересказ по этим опорам' : englishFields[field]
    const label = element('label', title)
    const input = element('textarea')
    input.id = 'english-' + field
    input.value = values[field] ?? ''
    input.rows = field === 'cues' ? 3 : 7
    input.required = true
    label.htmlFor = input.id
    inputs[field] = input
    form.append(label, input)
  }
  const submit = element('button', 'Сохранить', 'primary')
  submit.type = 'submit'
  const actions = element('div', '', 'actions')
  actions.append(submit, link('Отмена', path, 'secondary'))
  if (section === 'reading' && Object.hasOwn(progress.english, card.id)) {
    actions.append(button('Вернуть исходные материалы', () => {
      if (confirm('Вернуть исходные материалы этой темы во всех трёх режимах?') &&
          save(state => setEnglishMode(state, card, 'reset'), message)) location.hash = path
    }, 'secondary'))
  }
  form.append(actions, message)
  form.addEventListener('submit', event => {
    event.preventDefault()
    const draft = Object.fromEntries(fields.map(field => [field, inputs[field].value.trim()]))
    if (fields.some(field => !draft[field])) {
      message.textContent = 'Заполни все поля.'
      return
    }
    let value = draft
    if (isParagraphs) {
      const texts = draft.text.split(/\n\s*\n/)
      const translations = draft.translation.split(/\n\s*\n/)
      if (texts.length !== translations.length) {
        message.textContent = 'В тексте и переводе должно быть одинаковое число абзацев.'
        return
      }
      value = texts.map((text, i) => ({ text, translation: translations[i] }))
    }
    if (section === 'reading' && draft.text !== topic.reading.text &&
        !confirm(updateNotice + ' Сохранить новый текст?')) return
    if (save(state => setEnglishMode(state, card, section, value), message)) location.hash = path
  })
  main.append(form)
}

function englishScreen(subject, routeMode, selected, editing) {
  if (routeMode === 'guide') {
    englishGuide(subject)
    return
  }
  const mode = Object.hasOwn(englishModes, routeMode) ? routeMode : 'read'
  const card = subject.cards.find(item => item.id === selected)
  if (!card && !Object.hasOwn(englishModes, routeMode)) {
    heading(subject.title, 'home', 'Предметы')
    const nav = element('nav', '', 'menu english-menu')
    nav.setAttribute('aria-label', 'Способы изучения текста')
    for (const [id, label] of Object.entries(englishModes)) nav.append(link(label, 'english/' + id, 'secondary'))
    nav.append(link('Подготовить свой вариант', 'english/guide', 'english-guide-link'))
    main.append(nav)
    return
  }
  if (!card) {
    heading(englishModes[mode], 'english', 'Английский')
    const list = element('ul', '', 'index')
    for (const topic of subject.cards) {
      const row = element('li')
      const entry = link('', 'english/' + mode + '/' + topic.id)
      entry.append(element('span', topic.question), status(topic))
      row.append(entry)
      list.append(row)
    }
    main.append(list)
    return
  }
  const path = 'english/' + mode + '/' + card.id
  const edit = path + '/edit'
  const topic = englishText(card, progress)
  heading(card.question, 'english/' + mode, englishModes[mode])
  if (editing || routeMode === 'edit') {
    englishEditor(card, mode, topic, path)
    return
  }
  const nav = element('nav', '', 'actions english-modes')
  nav.setAttribute('aria-label', 'Способы изучения текста')
  for (const [id, label] of Object.entries(englishModes)) {
    const item = link(label, 'english/' + id + '/' + card.id, id === mode ? 'primary' : 'secondary')
    if (id === mode) item.setAttribute('aria-current', 'page')
    nav.append(item)
  }
  main.append(nav)
  const article = element('article', '', 'sheet english-topic')
  if (mode === 'read') {
    article.append(englishSection('Текст для чтения', topic.reading.text),
      englishSection('Перевод текста', topic.reading.translation, true))
    for (const extra of card.answer) {
      if (/^(Словарь|Вопросы для тренировки|Оригинал из учебника)/.test(extra.title)) {
        const title = /^(Словарь|Вопросы)/.test(extra.title) && Object.hasOwn(progress.english, card.id)
          ? extra.title + ' к исходному тексту' : extra.title
        article.append(englishSection(title, extra.paragraphs.join('\n\n'), true))
      }
    }
    if (!topic.recall || !topic.paragraphs) article.append(element('p', updateNotice, 'english-warning'))
  } else if (mode === 'recall' && topic.recall) {
    article.append(englishSection('Опорные слова', topic.recall.cues),
      englishSection('Свериться с пересказом', topic.recall.text, true),
      englishSection('Перевод пересказа', topic.recall.translation, true))
  } else if (mode === 'paragraphs' && topic.paragraphs) {
    const paragraphs = element('ol', '', 'english-paragraphs')
    for (const [index, item] of topic.paragraphs.entries()) {
      const entry = element('li')
      entry.append(element('h2', 'Абзац ' + (index + 1), 'paragraph-title'),
        englishSection('Свериться с пересказом абзаца', item.text, true),
        englishSection('Перевод абзаца', item.translation, true))
      paragraphs.append(entry)
    }
    article.append(paragraphs)
  } else article.append(element('p', updateNotice, 'english-warning'))

  const ready = mode === 'read' || Boolean(topic[mode])
  const actions = element('div', '', 'actions')
  const message = messageLine()
  actions.append(link(ready ? 'Изменить свой вариант' : 'Заполнить вручную', edit, 'secondary'))
  if (ready) actions.append(button(progress.marks[card.id] === 'learned' ? 'Повторить' : 'Выучил', () => {
    const value = progress.marks[card.id] === 'learned' ? 'repeat' : 'learned'
    if (save(state => ({ ...state, marks: { ...state.marks, [card.id]: value } }), message)) render(false)
  }, 'secondary'))
  article.append(actions, message)
  main.append(article)
}

function historyChoices(subject, mode) {
  const choices = element('nav', '', 'menu history-menu')
  choices.setAttribute('aria-label', 'Разделы истории')
  choices.append(link('Все шесть разделов', 'history/' + mode + '/all', 'primary'))
  for (const section of subject.cards) {
    choices.append(link(section.question, 'history/' + mode + '/' + section.id, 'secondary'))
  }
  main.append(choices)
}

function historyTest(section, questions) {
  if (historyQuiz?.section !== section) {
    historyQuiz = { section, deck: makeTicket(questions, questions.length), index: 0, correct: 0, choice: null }
  }
  const { deck, index, correct, choice } = historyQuiz
  const item = deck[index]
  const panel = element('article', '', 'sheet')
  if (!item) {
    panel.append(element('h2', 'Тест завершён'), element('p', `Верных ответов: ${correct} из ${deck.length}.`),
      button('Начать заново', () => { historyQuiz = null; render() }))
    main.append(panel)
    return
  }
  panel.append(element('p', `Вопрос ${index + 1} из ${deck.length}`, 'quiet'), element('h2', item.question))
  const options = historyQuiz.options ??= makeTicket(item.options, item.options.length)
  const choices = element('div', '', 'history-options')
  for (const option of options) {
    const control = button(option, () => {
      historyQuiz.choice = option
      if (option === item.correct) historyQuiz.correct++
      render(false)
      main.querySelector('.history-feedback').focus()
    }, 'secondary')
    if (choice !== null) {
      control.disabled = true
      if (option === item.correct) control.classList.add('correct-option')
      else if (option === choice) control.classList.add('wrong-option')
    }
    choices.append(control)
  }
  panel.append(choices)
  if (choice !== null) {
    const feedback = element('div', '', 'history-feedback')
    feedback.tabIndex = -1
    feedback.setAttribute('role', 'status')
    feedback.append(element('strong', choice === item.correct ? 'Верно' : 'Правильный ответ: ' + item.correct),
      element('p', item.explanation))
    panel.append(feedback, button(index + 1 === deck.length ? 'Показать результат' : 'Следующий вопрос', () => {
      historyQuiz.index++
      historyQuiz.choice = null
      historyQuiz.options = null
      render()
    }))
  }
  main.append(panel)
}

function historyOral(subject, section, selected, questions) {
  const card = questions.find(item => item.id === selected)
  const path = 'history/oral/' + section
  if (card) {
    const chapter = subject.cards.find(item => item.id === card.section)
    const panel = element('article', '', 'sheet')
    panel.append(element('p', chapter.answer[0].paragraphs[card.topic - 1], 'quiet'),
      element('h2', card.question), englishSection('Показать пример ответа', card.answer, true))
    panel.append(link('К списку вопросов', path, 'secondary'))
    main.append(panel)
    return
  }
  main.append(element('p', 'Ответь своими словами, затем сравни с примером. На зачёте преподаватель может сформулировать вопрос иначе.'))
  const random = questions[Math.floor(Math.random() * questions.length)]
  main.append(link('Случайный вопрос', path + '/' + random.id, 'primary'))
  for (const chapter of subject.cards) {
    const rows = questions.filter(item => item.section === chapter.id)
    if (rows.length === 0) continue
    const list = element('ul', '', 'index')
    for (const item of rows) {
      const row = element('li')
      const entry = link('', path + '/' + item.id)
      entry.append(element('span', item.question), element('span', chapter.answer[0].paragraphs[item.topic - 1], 'quiet'))
      row.append(entry)
      list.append(row)
    }
    main.append(element('h2', chapter.question), list)
  }
}

function historyScreen(subject, mode, section, selected) {
  if (mode !== 'quiz' && mode !== 'oral') {
    heading(subject.title, 'home', 'Предметы')
    const menu = element('nav', '', 'menu history-menu')
    menu.setAttribute('aria-label', 'Способы подготовки по истории')
    menu.append(link('Тест', 'history/quiz', 'primary'), link('Ответ на вопрос', 'history/oral', 'secondary'))
    main.append(menu)
    return
  }
  const title = mode === 'quiz' ? 'Тест' : 'Ответ на вопрос'
  const validSection = section === 'all' || subject.cards.some(item => item.id === section)
  heading(title, validSection ? 'history/' + mode : 'history', validSection ? 'Выбор раздела' : 'Отечественная история')
  if (!validSection) {
    historyChoices(subject, mode)
    return
  }
  const bank = historyPractice[mode]
  const questions = section === 'all' ? bank : bank.filter(item => item.section === section)
  if (mode === 'quiz') historyTest(section, questions)
  else historyOral(subject, section, selected, questions)
}

function render(resetScroll = true) {
  const [id, mode, card, action] = location.hash.slice(1).split('/')
  const subject = subjects.find(item => item.id === id)
  if (mode !== 'training') training = null
  if (mode !== 'exam') exam = null
  if (id !== 'history' || mode !== 'quiz' || !card) historyQuiz = null
  main.replaceChildren()
  if (id === 'backup') backup()
  else if (!subject) home()
  else if (id === 'english') englishScreen(subject, mode, card, action === 'edit')
  else if (id === 'history') historyScreen(subject, mode, card, action)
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
    const resources = await Promise.all([...subjectIds, 'history-practice'].map(async id => {
      const result = await fetch(new URL(`./data/${id}.json`, import.meta.url))
      if (!result.ok) throw new Error('Материалы недоступны')
      return result.json()
    }))
    subjects = resources.slice(0, subjectIds.length)
    historyPractice = resources.at(-1)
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
