const cyrillic = /\p{Script=Cyrillic}/u
const relation = /[=≤≥≈→≠<>∫Σ√]/
const boundary = /(?<=[:;,])\s+|(?<=[.!?])\s+(?=[А-ЯЁA-Z(∫Σ√])/u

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
