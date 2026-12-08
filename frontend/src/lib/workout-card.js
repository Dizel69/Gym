// A finished session drawn as one picture: the name, the exercises and the weights,
// ready to send into a chat. The text is pure so a test can read it. The canvas is
// only how that text becomes a file.
import { EXIDX } from './exercises.js'
import { setLabel, sessionVolume } from './history.js'
import { exerciseNameFor, t } from './i18n-core.js'
import { capWords, fmtDate, fmtVol, durPart } from './format.js'
import { hasCompletedWork, isWarmupRow } from './workout-model.js'
import { MOBILE } from './mobile.js'

const FONT = '"Segoe UI", Roboto, Helvetica, Arial, sans-serif'
const W = 1080
const PAD = 72
const GREEN = '#30d158'

// Four ways to send the same session (upstream share card, adapted). Parts the owner
// switches off are listed in S.shareCard.hidden. A photo stays on this send only.
export const SHARE_TEMPLATES = ['classic', 'photo', 'lifts', 'sticker']
export const SHARE_ELEMENTS = ['title', 'date', 'duration', 'volume', 'sets', 'prs', 'exercises', 'streak', 'logo']

export function shownElements(hidden = []) {
  const off = new Set(Array.isArray(hidden) ? hidden : [])
  return Object.fromEntries(SHARE_ELEMENTS.map(id => [id, !off.has(id)]))
}

export function sharePrefs(S) {
  const p = S?.shareCard
  const template = SHARE_TEMPLATES.includes(p?.template) ? p.template : 'classic'
  return { template, show: shownElements(p?.hidden) }
}

function loggedSets(entry) {
  const done = (entry.sets || []).filter(hasCompletedWork)
  const work = done.filter(s => !isWarmupRow(s))
  return work.length ? work : done
}

/** The words on the card. Warm-ups stay off when the exercise has working sets. */
export function workoutCardModel(w, unit = 'kg') {
  const rows = (w?.entries || []).map(e => {
    const shown = loggedSets(e)
    if (!shown.length) return null
    const ex = EXIDX[e.id]
    return {
      name: capWords(ex ? exerciseNameFor(ex) : (e.n || e.id || '')),
      sets: shown.map(s => setLabel(e.id, s, e.target)).join(' · '),
      pr: !!(w.prs && w.prs.includes(e.id)),
      setCount: shown.length,
    }
  }).filter(Boolean)
  const vol = sessionVolume(w)
  const duration = durPart((w?.end || 0) - (w?.start || 0)).join(' ')
  const volume = vol ? fmtVol(vol, unit) : ''
  const meta = [duration, volume].filter(Boolean).join(' · ')
  return {
    title: capWords(w?.name || t('Workout')),
    when: w?.d ? fmtDate(w.d, true, true) : '',
    meta,
    duration,
    volume,
    setCount: rows.reduce((n, r) => n + r.setCount, 0),
    prCount: rows.filter(r => r.pr).length,
    rows,
  }
}

function wrap(ctx, text, max, font) {
  ctx.font = font
  const words = String(text || '').split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const out = []
  let cur = words[0]
  for (let i = 1; i < words.length; i++) {
    const next = cur + ' ' + words[i]
    if (ctx.measureText(next).width <= max) cur = next
    else { out.push(cur); cur = words[i] }
  }
  out.push(cur)
  return out
}

/** Paint `model` onto `canvas`. `photo` is an Image for the Photo template, this send only. */
export function paintWorkoutCard(canvas, model, { photo = null } = {}) {
  const show = model.show || shownElements()
  const template = SHARE_TEMPLATES.includes(model.template) ? model.template : 'classic'
  const rows = show.exercises ? model.rows : []
  const measure = canvas.getContext('2d')
  const inner = W - PAD * 2
  const titleFont = template === 'sticker' ? `700 84px ${FONT}` : `700 56px ${FONT}`
  const nameFont = template === 'lifts' ? `600 44px ${FONT}` : `600 36px ${FONT}`
  const setFont = `400 30px ${FONT}`
  const titleLines = show.title ? wrap(measure, model.title, inner, titleFont) : []
  const drawn = rows.map(r => ({
    name: wrap(measure, r.name, inner - (show.prs && r.pr ? 88 : 0), nameFont),
    sets: template === 'sticker' || !show.sets ? [] : wrap(measure, r.sets, template === 'lifts' ? inner * 0.42 : inner, setFont),
    pr: show.prs && r.pr,
    lift: template === 'lifts',
  }))
  const sub = cardSub(model, show)
  const chips = template === 'sticker' ? stickerChips(model, show) : []
  const streakLine = show.streak && model.streak ? t('{0} week streak', model.streak) : ''
  const lineH = template === 'sticker' ? 96 : 68
  const height = PAD + 120 + titleLines.length * lineH + (sub ? 56 : 0) + (streakLine ? 48 : 0)
    + chips.length * 72
    + drawn.reduce((n, r) => n + r.name.length * (template === 'lifts' ? 56 : 48) + r.sets.length * 42 + (template === 'sticker' ? 16 : 40), 0)
    + (show.exercises && !drawn.length ? 60 : 0)
    + (show.logo ? 80 : 36)
  canvas.width = W
  canvas.height = Math.max(height, template === 'photo' ? 1080 : 420)
  const ctx = canvas.getContext('2d')
  if (template === 'photo' && photo) drawCover(ctx, photo, canvas.width, canvas.height)
  ctx.fillStyle = template === 'photo' && photo ? 'rgba(8,10,14,.62)' : (template === 'sticker' ? '#0e1116' : '#121418')
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (template !== 'photo') {
    ctx.fillStyle = GREEN
    ctx.fillRect(0, 0, canvas.width, template === 'sticker' ? 18 : 10)
  }

  let y = PAD
  if (show.logo && template !== 'sticker') {
    ctx.font = `700 22px ${FONT}`
    ctx.fillStyle = GREEN
    ctx.fillText('OPENGYM', PAD, y + 22)
    y += 52
  }
  ctx.fillStyle = '#f4f6f8'
  ctx.font = titleFont
  for (const line of titleLines) { ctx.fillText(line, PAD, y + (template === 'sticker' ? 80 : 52)); y += lineH }
  y += 6
  if (sub) {
    ctx.font = `400 28px ${FONT}`
    ctx.fillStyle = '#9aa3b2'
    ctx.fillText(sub, PAD, y + 28)
    y += 48
  }
  if (streakLine) {
    ctx.font = `600 28px ${FONT}`
    ctx.fillStyle = '#ff9f0a'
    ctx.fillText(streakLine, PAD, y + 28)
    y += 48
  }
  for (const chip of chips) {
    roundBox(ctx, PAD, y, inner, 60)
    ctx.font = `600 28px ${FONT}`
    ctx.fillStyle = '#9aa3b2'
    ctx.fillText(chip.label, PAD + 24, y + 40)
    ctx.font = `700 28px ${FONT}`
    ctx.fillStyle = '#f4f6f8'
    ctx.fillText(chip.value, PAD + inner - 24 - ctx.measureText(chip.value).width, y + 40)
    y += 72
  }
  if (template !== 'sticker' && (titleLines.length || sub)) {
    y += 8
    ctx.strokeStyle = 'rgba(255,255,255,.12)'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke()
    y += 32
  }

  if (show.exercises && !drawn.length) {
    ctx.font = `400 30px ${FONT}`
    ctx.fillStyle = '#9aa3b2'
    ctx.fillText(t('No exercises yet.'), PAD, y + 30)
    y += 60
  }
  drawn.forEach((r, i) => {
    ctx.font = nameFont
    ctx.fillStyle = '#f4f6f8'
    r.name.forEach((line, li) => {
      ctx.fillText(line, PAD, y + (template === 'lifts' ? 44 : 36))
      if (li === 0 && r.pr) {
        const nameW = ctx.measureText(line).width
        ctx.font = `700 22px ${FONT}`
        ctx.fillStyle = GREEN
        ctx.fillText('PR', PAD + nameW + 18, y + 34)
        ctx.font = nameFont
        ctx.fillStyle = '#f4f6f8'
      }
      y += template === 'lifts' ? 56 : 48
    })
    if (r.lift && r.sets.length) {
      ctx.font = setFont
      ctx.fillStyle = '#d5dbe6'
      const line = r.sets[0]
      const tw = ctx.measureText(line).width
      ctx.fillText(line, W - PAD - tw, y - 16)
    } else {
      ctx.font = setFont
      ctx.fillStyle = '#d5dbe6'
      r.sets.forEach(line => { ctx.fillText(line, PAD, y + 30); y += 42 })
    }
    y += template === 'sticker' ? 4 : 10
    if (!r.lift && i < drawn.length - 1) {
      ctx.strokeStyle = 'rgba(255,255,255,.08)'
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke()
      y += 22
    }
  })
  if (show.logo) {
    ctx.font = `600 22px ${FONT}`
    ctx.fillStyle = '#6b7280'
    ctx.fillText('openGym', PAD, canvas.height - 48)
  }
}

function cardSub(model, show) {
  return [
    show.date ? model.when : '',
    show.duration ? model.duration : '',
    show.volume ? model.volume : '',
    show.prs && model.prCount ? t('{0} PR', model.prCount) : '',
  ].filter(Boolean).join('   ·   ')
}

function stickerChips(model, show) {
  const chips = []
  if (show.duration && model.duration) chips.push({ label: t('Time'), value: model.duration })
  if (show.volume && model.volume) chips.push({ label: t('Lifted'), value: model.volume })
  if (show.sets && model.setCount) chips.push({ label: t('Sets'), value: String(model.setCount) })
  if (show.prs && model.prCount) chips.push({ label: t('Records'), value: String(model.prCount) })
  return chips
}

function roundBox(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(255,255,255,.06)'
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, 16)
  else ctx.rect(x, y, w, h)
  ctx.fill()
}

function drawCover(ctx, img, w, h) {
  const iw = img.naturalWidth || img.width
  const ih = img.naturalHeight || img.height
  if (!iw || !ih) return
  const scale = Math.max(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

function blobOf(canvas) {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
}

function base64Of(blob) {
  return new Promise((resolve, reject) => {
    const rd = new FileReader()
    rd.onload = () => resolve(String(rd.result).split(',')[1] || '')
    rd.onerror = () => reject(rd.error)
    rd.readAsDataURL(blob)
  })
}

/** Hand the painted card to the phone share sheet, or save the file on the web. */
export async function shareWorkoutCard(canvas, title, filename = 'opengym-workout.png') {
  const blob = await blobOf(canvas)
  if (!blob) return 'saved'
  if (MOBILE) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const written = await Filesystem.writeFile({ path: filename, data: await base64Of(blob), directory: Directory.Cache })
    await Share.share({ title, url: written.uri, dialogTitle: title })
    return 'shared'
  }
  const file = new File([blob], filename, { type: 'image/png' })
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title })
    return 'shared'
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  return 'saved'
}
