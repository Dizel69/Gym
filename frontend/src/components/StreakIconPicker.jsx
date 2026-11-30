import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { t } from '../lib/i18n.js'
import { EMOJI_IDEAS, FLAME_CHOICES, firstEmoji, iconChoice, pickValue } from '../lib/streak-icons.js'
import StreakFlame from './StreakFlame.jsx'
import Icon from './Icon.jsx'
import { Button } from './ui.jsx'

const NAMES = () => ({
  flame: t('Flame'), bolt: t('Bolt'), starFill: t('Star'), heart: t('Heart'), rocket: t('Rocket'),
  crown: t('Crown'), trophy: t('Trophy'), sun: t('Sun'), dumbbell: t('Dumbbell'), kettlebell: t('Kettlebell'),
})

/** Pick the streak's picture. The glow around it follows that picture's colour. */
export default function StreakIconPicker () {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const own = iconChoice(S)
  const [typed, setTyped] = useState(own?.k === 'emoji' ? own.v : '')
  const [bad, setBad] = useState(false)
  const set = pick => {
    const v = pickValue(pick)
    update(s => { if (v) s.flameIcon = v; else delete s.flameIcon })
  }
  const onType = e => {
    const raw = e.target.value
    setTyped(raw)
    const em = firstEmoji(raw)
    setBad(!!raw.trim() && !em)
    if (em) set({ k: 'emoji', v: em })
  }
  const current = own ? own.k + ':' + own.v : 'def'
  const names = NAMES()
  return <div className="sip">
    <h3>{t('Streak flame')}</h3>
    <div className="sip-preview" aria-hidden="true">
      <StreakFlame /><b>{t('{0} week streak', 12)}</b>
    </div>
    <div className="small muted sip-cap">{t('The color around it follows your pick, in light and dark.')}</div>
    <div className="sip-h small muted">{t('openGym icons')}</div>
    <div className="glyph-grid" role="radiogroup" aria-label={t('openGym icons')}>
      {FLAME_CHOICES.map(ch => {
        const on = ch.def ? current === 'def' : current === 'icon:' + ch.v
        return <button key={ch.v} type="button" role="radio" aria-checked={on} aria-label={names[ch.v]}
          className={'glyph-cell sip-cell' + (on ? ' on' : '')} style={{ color: ch.c }}
          onClick={() => { setTyped(''); setBad(false); set(ch.def ? null : { k: 'icon', v: ch.v }) }}>
          {ch.def ? <StreakFlame plain /> : <Icon name={ch.v} />}
        </button>
      })}
    </div>
    <div className="sip-h small muted">{t('Or any emoji')}</div>
    <div className="sip-emoji">
      {EMOJI_IDEAS.map(e => <button key={e} type="button" className={'glyph-cell sip-cell sip-e' + (current === 'emoji:' + e ? ' on' : '')}
        aria-pressed={current === 'emoji:' + e} onClick={() => { setTyped(e); setBad(false); set({ k: 'emoji', v: e }) }}>{e}</button>)}
    </div>
    <input className="input sip-input" value={typed} onChange={onType} maxLength={24} inputMode="text" autoComplete="off"
      aria-label={t('Or any emoji')} placeholder={t('Type or paste an emoji')} aria-invalid={bad} />
    {bad && <div className="small sip-bad" role="status">{t('That one is not an emoji. Any emoji works, letters do not.')}</div>}
    <div style={{ height: 14 }} />
    <Button icon="reset" disabled={!own} onClick={() => { setTyped(''); setBad(false); set(null) }}>{t('Reset to default')}</Button>
  </div>
}
