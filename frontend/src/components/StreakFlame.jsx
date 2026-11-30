import { useStore } from '../store/useStore.js'
import Icon from './Icon.jsx'
import { iconChoice } from '../lib/streak-icons.js'

/** The streak's flame, or the picture chosen in Settings. `plain` is always the ordinary flame. */
export default function StreakFlame ({ plain = false }) {
  const own = iconChoice(useStore(s => s.S))
  if (own && !plain) return <span className={'flame-own own-' + own.k} aria-hidden="true">
    {own.k === 'icon' ? <Icon name={own.v} /> : <span className="own-e">{own.v}</span>}
  </span>
  return <Icon name="flame" style={{ color: 'var(--orange)' }} />
}
