// Settings → Reminders → Sounds (Android app): the workout-day reminder can ring
// with the phone's default, silence, one of the phone's sounds, or a sound of
// one's own. Tap one to hear it.
import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { unlock, playUserTone } from '../lib/sound.js'
import { soundsOf } from '../lib/user-sounds.js'
import { reminderSoundOf, setReminderSound, reminderSoundsBuilt, pickPhoneSound, previewPhoneSound } from '../lib/reminder-sounds.js'
import { Section, Row, Button } from './ui.jsx'

const KIND = 'workout'

/** The name of a choice, as the row shows it. */
export function choiceName(S, c) {
  if (!c) return t('Phone default')
  if (c.tone === 'none') return t('Silent')
  if (c.tone === 'sys') return c.name || t('Phone sound')
  if (c.tone.startsWith('u:')) return soundsOf(S).find(e => 'u:' + e.id === c.tone)?.name || t('Sound')
  return t('Phone default')
}

function hear(S, c) {
  if (!c || c.tone === 'sys') { previewPhoneSound(c?.uri || null); return }
  if (c.tone === 'none') return
  unlock(true)
  const own = c.tone.startsWith('u:') ? soundsOf(S).find(e => 'u:' + e.id === c.tone) : null
  if (own) playUserTone(true, 'u:' + own.m.hash)
}

export function ReminderSoundSheet({ close }) {
  const S = useStore(s => s.S)
  const cur = reminderSoundOf(S, KIND)
  const set = c => { useStore.getState().update(s => { setReminderSound(s, KIND, c) }); hear(useStore.getState().S, c) }
  const is = tone => (cur ? cur.tone === tone : tone === null)
  const phone = async () => {
    const p = await pickPhoneSound(cur?.tone === 'sys' ? cur.uri : null)
    if (p) set({ tone: 'sys', uri: p.uri, name: p.name })
  }
  const row = (key, title, tone, onClick, subtitle) => <Row key={key} icon={is(tone) ? 'speaker' : 'play'} iconTint="var(--red)" title={title}
    subtitle={subtitle} accessory={is(tone) ? 'check' : 'none'} onClick={onClick} />
  const own = soundsOf(S)
  return <>
    <h3>{t('Workout day reminder')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Tap one to hear it. It rings even with the app closed.')}</div>
    <Section>
      {row('default', t('Phone default'), null, () => set(null), t('Whatever your phone uses for notifications.'))}
      {row('sys', t('Pick a phone sound…'), 'sys', phone, cur?.tone === 'sys' ? cur.name || null : t('Any of the sounds on your phone.'))}
      {row('none', t('Silent'), 'none', () => set({ tone: 'none' }), t('Shows up, keeps quiet.'))}
    </Section>
    <Section title={t('Your own sounds')} footer={own.length ? null : t('Add one under Timer alerts. It stays on this device.')}>
      {own.map(e => row('u' + e.id, e.name, 'u:' + e.id, () => set({ tone: 'u:' + e.id })))}
    </Section>
    <div style={{ height: 14 }} />
    <Button variant="primary" onClick={close}>{t('Done')}</Button>
  </>
}

const soundSheet = () => useUI.getState().openSheet(close => <ReminderSoundSheet close={close} />)

/** The section on the Reminders page. Only the Android app can ring a chosen file. */
export default function ReminderSounds({ built = null }) {
  const S = useStore(s => s.S)
  const [ok, setOk] = useState(built)
  useEffect(() => { if (built == null) reminderSoundsBuilt().then(setOk, () => setOk(false)) }, [built])
  if (!ok) return null
  return <Section title={t('Sounds')} footer={t('Tap one to hear it. It rings even with the app closed.')}>
    <Row icon="bell" iconTint="var(--red)" title={t('Workout day reminder')}
      subtitle={t('Reminds you at this time on days that have a routine planned.')}
      value={choiceName(S, reminderSoundOf(S, KIND))} accessory="chevron" onClick={soundSheet} />
  </Section>
}
