// Settings → Timer alerts: a sound of one's own for the end of a rest.
import { useRef, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { soundStore } from '../lib/sound-store.js'
import { unlock, restEnd } from '../lib/sound.js'
import { soundsOf, addSound, removeSound, setSlot, slotChoice, nameFromFile, SOUNDS_MAX } from '../lib/user-sounds.js'
import { wavStillUsed } from '../lib/voice-clips.js'
import { Section, Row, Button } from './ui.jsx'
import Icon from './Icon.jsx'

const toast = m => useUI.getState().toast(m)

export function soundErrorText(e) {
  switch (e?.code) {
    case 'too-large': return t('That file is too big. Max {0} MB.', e.mb)
    case 'silent': return t('That file is all silence. Nothing to play.')
    default: return t('This sound cannot be read here. Try an MP3, M4A, WAV or OGG file.')
  }
}

const loadIngest = () => import('../lib/sound-ingest.js')

function durLabel(dur) {
  if (dur == null || !Number.isFinite(dur)) return ''
  const s = Math.round(dur * 10) / 10
  return (s >= 10 ? String(Math.round(s)) : String(s)) + ' s'
}

export default function OwnSounds() {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const list = soundsOf(S)
  const cur = slotChoice(S)
  const [busy, setBusy] = useState(false)
  const file = useRef(null)

  const hear = () => { unlock(true); restEnd(true, useStore.getState().S) }
  const pickOwn = e => {
    update(s => { setSlot(s, 'u:' + e.id) })
    hear()
  }
  const pickUsual = () => {
    update(s => { setSlot(s, '') })
    hear()
  }
  const onFile = async ev => {
    const f = ev.target.files && ev.target.files[0]
    ev.target.value = ''
    if (!f) return
    setBusy(true)
    try {
      const { ingestSoundFile } = await loadIngest()
      const out = await ingestSoundFile(f)
      await soundStore.put(out.media.hash, out.blob)
      let id = null
      update(s => {
        id = addSound(s, { name: nameFromFile(f.name), m: out.media })
        if (id) setSlot(s, 'u:' + id)
      })
      if (id) { hear(); toast(t('Added and picked. Tap it any time to hear it.')) }
      else toast(t('This sound cannot be read here. Try an MP3, M4A, WAV or OGG file.'))
    } catch (e) {
      toast(soundErrorText(e))
    } finally {
      setBusy(false)
    }
  }
  const remove = e => {
    const hash = e.m.hash
    update(s => { removeSound(s, e.id) })
    const left = useStore.getState().S
    if (!soundsOf(left).some(x => x.m.hash === hash) && !wavStillUsed(left, hash)) soundStore.del(hash).catch(() => {})
    toast(t('Sound removed.'))
  }

  return <Section title={t('Your own sounds')} footer={t('Up to 30 seconds, from an MP3, M4A, WAV or OGG file. Silence at either end is trimmed off. Kept on this device.')}>
    <Row icon={!cur ? 'speaker' : 'play'} iconTint="var(--pink)" title={t('The usual beeps')}
      accessory={!cur ? 'check' : 'none'} onClick={pickUsual} />
    {list.map(e => {
      const on = cur === 'u:' + e.id
      return <div key={e.id} className="lrow own-snd" data-own-sound={e.id}>
        <button type="button" className="own-snd-pick" onClick={() => pickOwn(e)} aria-pressed={on}>
          <span className="lrow-i" style={{ '--tint': 'var(--pink)' }}><Icon name={on ? 'speaker' : 'play'} /></span>
          <span className="lrow-m">
            <span className="lrow-t">{e.name}</span>
            {durLabel(e.m.dur) && <span className="lrow-s">{durLabel(e.m.dur)}</span>}
          </span>
          {on && <Icon name="check" className="lrow-k" />}
        </button>
        <Button variant="ghost" size="sm" icon="trash" aria-label={t('Remove {0}', e.name)} title={t('Remove')} onClick={() => remove(e)} />
      </div>
    })}
    {list.length < SOUNDS_MAX && <Row icon="plus" iconTint="var(--pink)" title={busy ? t('Loading…') : t('Add a sound')}
      accessory="none" onClick={() => { if (!busy) file.current?.click() }} />}
    <input ref={file} type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus" hidden onChange={onFile} data-own-sound-input />
  </Section>
}
