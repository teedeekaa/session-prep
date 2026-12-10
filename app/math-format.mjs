const cyrillic = /\p{Script=Cyrillic}/u
const relation = /[=≤≥≈→≠<>∫Σ√]/
const boundary = /(?<=[:;,])\s+|(?<=[.!?])\s+(?=[А-ЯЁA-Z(∫Σ√])/u
const compactRelation = /[^\s,;:!?"«»]+/gu
const tokenPattern = /(?<function>\b(?:arcsin|arccos|arctg|arcctg|sin|cos|tan|ctg|tg|lim|ln|log|exp|sup|inf|det|rank|ker)\b|[∫Σ√])|(?<relation>[=≤≥≈→≠<>∈∉⊂⊆∥])|(?<number>\d+(?:[.,]\d+)?)|(?<variable>[a-zA-Zα-ωΑ-Ωℕℤℚℝℂ][₀-₉⁰¹²³⁴-⁹′″‴ₐ-ₜ]*)/gu

export function mathSegments(paragraph) {
  const segments = []
  for (const part of paragraph.split(boundary)) {
    const formula = !cyrillic.test(part) && relation.test(part)
    const previous = segments.at(-1)
    if (!formula && previous && !previous.formula) previous.text += ' ' + part
    else segments.push({ text: part, formula })
  }
  return segments
}

export function mathTokens(formula) {
  const tokens = []
  let end = 0
  for (const match of formula.matchAll(tokenPattern)) {
    if (match.index > end) tokens.push({ text: formula.slice(end, match.index) })
    const kind = Object.keys(match.groups).find(key => match.groups[key] !== undefined)
    tokens.push({ text: match[0], kind })
    end = match.index + match[0].length
  }
  if (end < formula.length) tokens.push({ text: formula.slice(end) })
  return tokens
}

export function inlineMath(paragraph) {
  const parts = []
  let end = 0
  for (const match of paragraph.matchAll(compactRelation)) {
    if (cyrillic.test(match[0]) || !relation.test(match[0])) continue
    const text = match[0].replace(/[.]$/, '')
    if (match.index > end) parts.push({ text: paragraph.slice(end, match.index), formula: false })
    parts.push({ text, formula: true })
    end = match.index + text.length
  }
  if (end < paragraph.length) parts.push({ text: paragraph.slice(end), formula: false })
  return parts
}
