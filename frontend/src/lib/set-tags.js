// A colour tag on one set (upstream 1.4.5): the lifter's own code, whatever it means to them
// (a grip, a machine, "felt off", a top set). It rides on the set row as `tag`, one of
// SET_TAGS' ids, an optional field: a set without it is what it always was, and an app from
// before this ignores it. On a per-side set the tag is on the row, not a side. It syncs with
// the workout, shows beside the set number and in the journal, and goes into the CSV export
// (`set_color`). Never colour alone: every tag has a shape and a name too, so it reads
// without colour vision and to a screen reader.
import { t, getLang } from './i18n-core.js'

export const SET_TAGS = [
  { id: 'red', color: '#ff453a', shape: '●' },
  { id: 'orange', color: '#ff9f0a', shape: '▲' },
  { id: 'yellow', color: '#ffd60a', shape: '■' },
  { id: 'green', color: '#30d158', shape: '◆' },
  { id: 'blue', color: '#0a84ff', shape: '★' },
  { id: 'purple', color: '#bf5af2', shape: '♥' },
]
const BY_ID = new Map(SET_TAGS.map(x => [x.id, x]))

// Band names already own 'Red'/'Yellow'/'Green'/'Blue' in Russian, and those are feminine
// («Красная»). A set tag is a colour name, so it uses its own keys.
const EN = { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple' }

/** The tag's name in the app's language. */
export function setTagName(id) {
  // Literal t() calls so the Russian pack check can see the keys. English keeps the plain
  // colour word; Russian uses the masculine names, not the feminine band names.
  switch (id) {
    case 'red': return getLang() === 'en' ? EN.red : t('Red colour')
    case 'orange': return getLang() === 'en' ? EN.orange : t('Orange colour')
    case 'yellow': return getLang() === 'en' ? EN.yellow : t('Yellow colour')
    case 'green': return getLang() === 'en' ? EN.green : t('Green colour')
    case 'blue': return getLang() === 'en' ? EN.blue : t('Blue colour')
    case 'purple': return getLang() === 'en' ? EN.purple : t('Purple colour')
    default: return ''
  }
}

/** The set's tag ({ id, color, shape }), or null for a plain set or one it does not know. */
export const setTagOf = s => (s && typeof s.tag === 'string' && BY_ID.get(s.tag)) || null

/** `row` with tag `id`, or without one for null, '' or an id that is not a tag. Never mutates. */
export function withSetTag(row, id) {
  const { tag: _old, ...rest } = row || {}
  return BY_ID.has(id) ? { ...rest, tag: id } : rest
}

/** The CSV cell: the tag's id ("blue"), blank without one. */
export const setTagCell = s => setTagOf(s)?.id || ''
