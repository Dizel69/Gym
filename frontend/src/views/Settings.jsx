import { useEffect, useRef, useState, forwardRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore, DEF, hasData } from '../store/useStore.js'
import { workoutControls } from '../lib/workout-controls.js'
import { convertStateUnit } from '../lib/units.js'
import { useUI } from '../store/useUI.js'
import { ACCENTS, todayISO, localTZ, weekStartOf, MONDAY, SUNDAY } from '../lib/format.js'
import { effortOf } from '../lib/history.js'
import { unlock, playOnSilentSupported } from '../lib/sound.js'
import OwnSounds from '../components/OwnSounds.jsx'
import VoiceSettings from '../components/VoiceSettings.jsx'
import ReminderSounds from '../components/ReminderSounds.jsx'
import { speak, speechSupported, voiceOpts } from '../lib/speech.js'
import { sampleCue } from '../lib/spoken-cues.js'
import { api, webauthnOK, passkeyLogin, passkeyRegister, IS_ANDROID } from '../lib/api.js'
import { pushSupported, enablePush, disablePush, sendTestPush, syncPushSubscription } from '../lib/push.js'
import { wakeLockSupported } from '../lib/wakelock.js'
import { t, LANGS, INSTR_LANGS, dateLocale } from '../lib/i18n.js'
import { DEMO, REPO } from '../lib/demo.js'
import { MOBILE, isAndroid, shareExport, syncReminder } from '../lib/mobile.js'
import { checkForUpdate, downloadAndInstall, fetchReleaseText, RELEASES_PAGE } from '../lib/update.js'
import { startTour, TUTORIALS, TUTORIAL_COPY } from '../lib/tour.js'
import { isOn, MODULES, GROUPS, PRESETS, PRESET, presetOf, applyPreset, setModule } from '../lib/modules.js'
import { offeredIcons } from '../lib/app-icon-variants.js'
import { appIconState, setAppIcon } from '../lib/app-icon.js'
import { forgetCoach } from '../lib/coach-api.js'
import { ConnectSheet } from './MobileOnboarding.jsx'
import { starterPlanSheet, confirmSheet, importFromApp, importFromHevy, equipmentProfileSheet, menuSheet, askAddDeviceData } from '../sheets.jsx'
import { csvExportSheet } from '../components/CsvExportSheet.jsx'
import Icon from '../components/Icon.jsx'
import { Section, Row, SelectRow, Switch, Segmented, Button, TextField } from '../components/ui.jsx'
import { durationSheet } from '../components/DurationWheel.jsx'
import { REST_MAX, REST_PAUSE_MIN, REST_PAUSE_MAX, fmtDuration, fmtRest } from '../lib/duration.js'
import { reviewYears, yearReview } from '../lib/year-review.js'
import { yearReviewSheet } from '../components/YearReview.jsx'
import { muscleTargetsSheet } from '../components/WeeklySets.jsx'
import { readForgotten, writeForgotten } from '../lib/forgotten-workout.js'
import { starterBands, newBandId, BAND_COLORS, bandsOf } from '../lib/bands.js'
import { EVERY_CHOICES, deloadCycleOf, setDeloadEvery, setDeloadAuto } from '../lib/deload-cycle.js'
import StreakIconPicker from '../components/StreakIconPicker.jsx'
import StreakFlame from '../components/StreakFlame.jsx'
import { currentRule, setStreakRule } from '../lib/streak-rule.js'

// The settings root (upstream's grouped pages, adapted). Same switches as the one long
// list; each row opens a page. Watches, integrations and extra languages stay out.
const PAGES = {
  workout: { title: 'Workout', icon: 'play', tint: 'var(--green)' },
  alerts: { title: 'Timer alerts', icon: 'speaker', tint: 'var(--pink)' },
  voice: { title: 'Voice', icon: 'personCircle', tint: 'var(--teal)', parent: 'alerts' },
  plan: { title: 'Plan & schedule', icon: 'calendar', tint: 'var(--orange)' },
  reminders: { title: 'Reminders', icon: 'bell', tint: 'var(--red)' },
  units: { title: 'Units & language', icon: 'ruler', tint: 'var(--teal)' },
  equipment: { title: 'Equipment', icon: 'kettlebell', tint: 'var(--indigo)' },
  look: { title: 'Look & Home', icon: 'palette', tint: 'var(--purple)' },
  modules: { title: 'Modules', icon: 'sparkles', tint: 'var(--acc)' },
  data: { title: 'Data & backup', icon: 'folder', tint: 'var(--blue)' },
  about: { title: 'About & updates', icon: 'info', tint: 'var(--grey)' },
  account: { title: 'Account', icon: 'personCircle', tint: 'var(--grey)' },
  advanced: { title: 'Fine-tuning', icon: 'wrench', tint: 'var(--grey)', parent: 'workout' },
}

function YearArchive({ S }) {
  const years = reviewYears(S)
  if (!isOn(S, 'motivation') || !years.length) return null
  return <Section title={t('Your year')} footer={t('Worked out from your log, so a past year stays open any month.')}>
    {years.map(year => {
      const review = yearReview(S, year)
      const lifted = review.tonnes >= 1
        ? t('{0} t', review.tonnes.toLocaleString(dateLocale(), { maximumFractionDigits: 1 }))
        : Math.round(review.volume) + ' ' + review.unit
      return <Row key={year} icon="calendar" iconTint="var(--green)" title={String(year)}
        subtitle={t('{0} workouts', review.workouts) + ' · ' + lifted}
        accessory="chevron" onClick={() => yearReviewSheet(year)} />
    })}
  </Section>
}

function ModulesPage({ S, update }) {
  const which = presetOf(S)
  return <>
    <Section footer={t('Switching an area off only hides it. Nothing is deleted, and it all comes back when you switch it on.')}>
      <div className="chips" style={{ margin: '4px 0 8px' }}>
        {PRESETS.map(p => (
          <button key={p.id} type="button" className={'chip' + (which === p.id ? ' on' : '')} onClick={() => update(s => applyPreset(s, p.id))}>{t(p.title)}</button>
        ))}
      </div>
      <div className="small dim">{which === 'custom' ? t('Custom') : t(PRESET[which].desc)}</div>
    </Section>
    {GROUPS.map(g => (
      <Section key={g.id} title={t(g.title)}>
        {MODULES.filter(m => m.group === g.id).map(m => (
          <Row key={m.id} icon={m.icon} iconTint={m.tint} title={t(m.title)} subtitle={t(m.desc)}>
            <Switch checked={isOn(S, m.id)} onChange={v => update(s => setModule(s, m.id, v))} />
          </Row>
        ))}
      </Section>
    ))}
  </>
}

function AppIconPicker({ toast }) {
  const [cur, setCur] = useState(null)
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    let gone = false
    appIconState().then(s => { if (gone || !s) return; setPhone(true); setCur(s.name) })
    return () => { gone = true }
  }, [])
  const pick = async id => {
    if (!phone) { toast(t('The icon changes on the Android app, once you leave it.')); return }
    try {
      const r = await setAppIcon(id)
      setCur(r.name)
      if (r.later) toast(t('The new icon shows up once you leave the app.'))
    } catch { toast(t('Could not change the icon.')) }
  }
  return <div className="lrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingTop: 13, paddingBottom: 14 }}>
    <span className="lrow-t">{t('App icon')}</span>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {offeredIcons(new Date(), cur).map(v => (
        <button key={v.id} type="button" aria-label={t(v.name)} onClick={() => pick(v.id)}
          style={{ width: 44, height: 44, borderRadius: 12, background: v.bg, color: v.fg, fontWeight: 700, border: cur === v.id ? '2px solid var(--acc)' : '2px solid var(--sep)' }}>
          {t(v.name).slice(0, 1)}
        </button>
      ))}
    </div>
    <span className="small dim">{t('The home screen of the Android app. It changes after you leave the app.')}</span>
  </div>
}

export default function Settings() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const user = useStore(s => s.user)
  const coachLocal = useStore(s => s.coachLocal)
  const { update, replaceState, setUser, pullState, pushState, adoptProfile, signOut, signOutAll, resetDemo, disconnectServer } = useStore()
  const toast = useUI(s => s.toast)
  const fileRef = useRef(null)
  const importRef = useRef(null)
  const wakeOK = wakeLockSupported()
  const [forgotten, setForgotten] = useState(() => readForgotten())
  const openBands = () => useUI.getState().openSheet(close => <BandEditor close={close} />)

  // Two honest choices on a unit switch (issue #22): convert the numbers, or keep them and only
  // change the label — the old behaviour, still right for someone who logged in lb all along
  // under a kg label. Closing the sheet leaves the unit as it was.
  const switchUnit = v => {
    if (v === S.unit) return
    menuSheet({
      title: t('Convert to {0}?', v),
      subtitle: t('Every stored weight — logged sets, working weights, routine targets, body weight, bar weights — is in {0}. Convert the numbers, or keep them and only change the label?', S.unit),
      items: [
        { icon: 'shuffle', label: t('Convert the numbers'), onClick: () => replaceState(convertStateUnit(useStore.getState().S, v)) },
        { icon: 'pencil', label: t('Keep the numbers, change the label'), onClick: () => update(s => { s.unit = v }) },
      ],
    })
  }

  // --- update check state ---
  const [updateInfo, setUpdateInfo] = useState(null) // { hasUpdate, latestVersion, apkUrl, hashUrl } | null
  const [android, setAndroid] = useState(false)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    // The in-app updater installs an .apk, so it only applies to the native Android build.
    // On iOS and the web this check is skipped and the update row never appears. isAndroid()
    // already answers false off the mobile build; the MOBILE check on top keeps the web bundle
    // from even asking (and from calling GitHub on every Settings visit).
    if (!MOBILE) return
    isAndroid().then(ok => { setAndroid(ok); if (ok) checkForUpdate().then(setUpdateInfo).catch(() => {}) })
  }, [])

  // The same check, on demand: the automatic one is silent when it finds nothing or cannot
  // reach GitHub, and a person who taps "Check for updates" deserves an answer either way.
  const checkNow = async () => {
    if (checking) return
    setChecking(true)
    try {
      const info = await checkForUpdate()
      setUpdateInfo(info)
      if (!info.hasUpdate) toast(t('You have the latest version.'))
    } catch {
      toast(t('Could not check for updates — are you online?'))
    }
    setChecking(false)
  }

  const onUpdateRowClick = () => {
    if (!updateInfo?.hasUpdate) return
    if (updateInfo.apkUrl) {
      // Start download & install
      const version = updateInfo.latestVersion
      confirmSheet({
        title: t('Update to {0}?', version),
        message: t('The latest version will be downloaded and the installer will open.'),
        confirmText: t('Download & Install'),
        onConfirm: async () => {
          // Open a progress sheet
          let closeProgress = null
          let setProgress = null
          useUI.getState().openSheet(close => {
            closeProgress = close
            return <DownloadProgress ref={fn => { setProgress = fn }} />
          }, { locked: true })
          try {
            // The release always publishes the checksum next to the APK. Without it the file is
            // not installed — a sideloaded binary is exactly the thing that should be verified.
            let expectedHash = null
            if (updateInfo.hashUrl) {
              try {
                expectedHash = (await fetchReleaseText(updateInfo.hashUrl)).split(/\s/)[0]
              } catch (e) { /* reported below */ }
            }
            if (!/^[0-9a-f]{64}$/i.test(expectedHash || '')) throw new Error(t('Checksum not available — not installing'))
            await downloadAndInstall(updateInfo.apkUrl, expectedHash, (received, total) => {
              if (setProgress) setProgress(received, total)
            })
            if (closeProgress) closeProgress()
          } catch (e) {
            if (closeProgress) closeProgress()
            toast(t('Update failed: {0}', e.message))
          }
        },
      })
    } else {
      // Update available but no APK asset — open the releases page
      window.open(RELEASES_PAGE, '_blank', 'noopener')
    }
  }

  const doExport = async () => {
    const json = JSON.stringify(S, null, 2)
    const name = 'opengym-backup-' + todayISO() + '.json'
    // WKWebView can't download blob URLs — the native build hands the file to the share sheet.
    if (MOBILE) {
      try { await shareExport(json, name); toast(t('Backup exported')) } catch (e) { /* share sheet dismissed */ }
      return
    }
    const blob = new Blob([json], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href)
    toast(t('Backup exported'))
  }
  const doImport = ev => {
    const f = ev.target.files[0]; if (!f) return
    const rd = new FileReader()
    rd.onload = () => {
      try {
        const data = JSON.parse(rd.result)
        if (!data.workouts || !data.routines) throw new Error('not an openGym backup')
        confirmSheet({ title: t('Import backup?'), message: t('This replaces all current data with the backup file.'), confirmText: t('Import'), danger: true, onConfirm: () => { replaceState(Object.assign(JSON.parse(JSON.stringify(DEF)), data), true); toast(t('Backup imported')) } })
      } catch (e) { toast(t('Import failed: {0}', e.message)) }
    }
    rd.readAsText(f)
  }
  // Ends the profile's sessions on every device — this one included, so on success it lands in
  // the same place as the plain sign-out above (home, local data cleared). On failure nothing
  // local is touched: still signed in here, and say so rather than leaving a half-signed-out app.
  const signOutEverywhere = () => confirmSheet({
    title: t('Sign out everywhere?'),
    message: t('Signs this profile out on every device, including this one. Your passkeys keep working — sign in with them again anytime.'),
    confirmText: t('Sign out everywhere'), danger: true,
    onConfirm: async () => {
      try { await signOutAll(); nav('/home'); toast(t('Signed out on all devices')) }
      catch (e) { toast(t('Could not sign out everywhere — you are still signed in.')) }
    },
  })
  // Signed in, the empty state is pushed to the profile like any other change, so the wipe
  // reaches the server and every device that syncs with it — the dialog has to say so. The Coach
  // keeps its data outside S in two homes that can both be in use on one phone: a file per
  // profile on the server, and — when it runs with the phone's own key — a file on the device.
  // Each is cleared on its own; forgetCoach() alone would pick one by mode. A failed call must
  // not stop the reset.
  const resetEverything = () => confirmSheet({
    title: t('Reset everything?'),
    message: user
      ? t('Deletes your plan, workouts and body weight from your profile on this server and on every signed-in device. This cannot be undone.')
      : t('Deletes your plan, workouts and body weight on this device. This cannot be undone.'),
    confirmText: t('Delete everything'), danger: true,
    onConfirm: () => {
      if (user) api('/api/coach/forget', { method: 'POST', body: '{}' }).catch(() => {})
      if (coachLocal?.mode === 'byok') forgetCoach().catch(() => {})
      replaceState(JSON.parse(JSON.stringify(DEF)), true)
      nav('/home'); toast(t('All data reset'))
    },
  })

  // A page of settings, or the root index. An unknown path stays on the root.
  const rawPage = useParams().page
  const page = PAGES[rawPage] ? rawPage : null
  const parent = page && PAGES[page].parent
  const showReminders = !!(user || MOBILE)
  // Back the way you came when there is a way, so the page slides back out. A link opened
  // with nothing behind it steps up to the parent.
  const back = () => {
    const up = !page ? '/home' : parent ? '/settings/' + parent : '/settings'
    if ((window.history.state?.idx || 0) > 0) nav(-1)
    else nav(up, { replace: true })
  }
  const open = id => nav('/settings/' + id)
  const acctCard = DEMO
    ? { title: t('Demo'), sub: t('Example data, stored only in this browser — change anything you like.') }
    : user
      ? { title: user.name || t('Account'), sub: MOBILE ? t('Synced with your openGym server.') : (user.login || t('Signed in — data syncs to this profile.')) }
      : MOBILE
        ? { title: t('This phone'), sub: t('All data stays on this phone') }
        : { title: t('Guest'), sub: t('Guest mode — data lives only in this browser.') }
  const letter = user && !DEMO ? (String(user.name || '').trim().slice(0, 1).toUpperCase() || '?') : ''

  return <div className="narrow">
    {page ? (
      <div className="sp-nav">
        <button className="sp-back" data-tour="sp-back" onClick={back}>
          <Icon name="chevronLeft" /><span>{parent ? t(PAGES[parent].title) : t('Settings')}</span>
        </button>
        <h1 className="sp-title">{t(PAGES[page].title)}</h1>
        <span />
      </div>
    ) : (
      <div className="sp-nav">
        <button className="sp-back" onClick={back} aria-label={t('Home')}><Icon name="chevronLeft" /><span>{t('Home')}</span></button>
      </div>
    )}

    {!page && <>
      <h1 className="sp-root-title">{t('Settings')}</h1>
      <Section>
        <button type="button" className="lrow tap sp-acct" data-tour="settings-account" onClick={() => open('account')}>
          <span className={'sp-avatar' + (letter ? ' on' : '')}>{letter || <Icon name="person" />}</span>
          <span className="lrow-m"><span className="lrow-t">{acctCard.title}</span><span className="lrow-s">{acctCard.sub}</span></span>
          <Icon name="chevronRight" className="lrow-c" />
        </button>
      </Section>
      <Section title={t('Training')}>
        <Row className="sp-root-row" icon="play" iconTint="var(--green)" title={t('Workout')} accessory="chevron" onClick={() => open('workout')} />
        <Row className="sp-root-row" icon="speaker" iconTint="var(--pink)" title={t('Timer alerts')} accessory="chevron" onClick={() => open('alerts')} />
        <Row className="sp-root-row" icon="calendar" iconTint="var(--orange)" title={t('Plan & schedule')} accessory="chevron" onClick={() => open('plan')} />
        {showReminders && <Row className="sp-root-row" icon="bell" iconTint="var(--red)" title={t('Reminders')} accessory="chevron" onClick={() => open('reminders')} />}
      </Section>
      <Section title={t('Set once')}>
        <Row className="sp-root-row" data-tour="settings-units" icon="ruler" iconTint="var(--teal)" title={t('Units & language')} value={S.unit} accessory="chevron" onClick={() => open('units')} />
        <Row className="sp-root-row" icon="kettlebell" iconTint="var(--indigo)" title={t('Equipment')} accessory="chevron" onClick={() => open('equipment')} />
        <Row className="sp-root-row" data-tour="settings-look" icon="palette" iconTint="var(--purple)" title={t('Look & Home')} accessory="chevron" onClick={() => open('look')} />
        <Row className="sp-root-row" icon="sparkles" iconTint="var(--acc)" title={t('Modules')}
          subtitle={t('Turn whole areas of the app on or off.')} accessory="chevron" onClick={() => open('modules')} />
      </Section>
      {MOBILE && <Section>
        <Row className="sp-root-row" icon="sparkles" iconTint="var(--acc)" title={t('AI Coach')} accessory="chevron"
          subtitle={coachLocal?.mode === 'server' ? t('Runs on your openGym server') : coachLocal?.mode === 'byok' ? t('Runs on this phone with your own API key') : t('Off — choose how the Coach should run.')}
          onClick={() => nav('/coach/setup')} />
      </Section>}
      <Section>
        <Row className="sp-root-row" data-tour="settings-data" icon="folder" iconTint="var(--blue)" title={t('Data & backup')} accessory="chevron" onClick={() => open('data')} />
        <Row className="sp-root-row" icon="info" iconTint="var(--grey)" title={t('About & updates')} value={'v' + __APP_VERSION__} accessory="chevron" onClick={() => open('about')} />
      </Section>
    </>}

    {page === 'account' && <>
    {/* ---------- account (demo and mobile builds have nothing to sign in to) ---------- */}
    <Section title={MOBILE ? (user ? t('Your server') : t('Your data')) : DEMO ? t('Demo') : t('Account')}>
      {MOBILE ? (user ? <>
        <Row icon="personCircle" iconTint="var(--grey)" title={user.name} subtitle={t('Synced with your openGym server.')} />
        {user.admin && <Row icon="wrench" iconTint="var(--indigo)" title={t('Admin dashboard')} accessory="chevron" onClick={() => nav('/admin')} />}
        <Row icon="signOut" iconTint="var(--red)" title={t('Disconnect')} danger onClick={() => confirmSheet({
          title: t('Disconnect from your server?'),
          message: t('Your data is synced to your server first, then this device switches back to local-only.'),
          confirmText: t('Disconnect'), danger: true,
          onConfirm: async () => { await disconnectServer(); nav('/home'); toast(t('Disconnected — back to local-only')) },
        })} />
      </> : <>
        <Row icon="lock" iconTint="var(--acc)" title={t('All data stays on this phone')} subtitle={t('No account, no cloud — back it up anytime with Export below.')} />
        <Row icon="link" iconTint="var(--indigo)" title={t('Connect to my server')} subtitle={t('Sync this device to your own self-hosted openGym instead.')} accessory="chevron"
          onClick={() => useUI.getState().openSheet(close => <ConnectSheet close={close} />)} />
      </>) : DEMO ? <>
        <Row icon="sparkles" iconTint="var(--acc)" title={t('You’re in the demo')} subtitle={t('Example data, stored only in this browser — change anything you like.')} />
        <Row icon="reset" iconTint="var(--blue)" title={t('Reset demo data')} accessory="chevron"
          onClick={() => confirmSheet({ title: t('Reset demo data?'), message: t('Puts the example plan, workouts and weigh-ins back the way they started.'), confirmText: t('Reset'), onConfirm: () => { resetDemo(); nav('/home'); toast(t('Demo data reset')) } })} />
        <Row icon="rocket" iconTint="var(--indigo)" title={t('Self-host openGym')} subtitle={t('Passkey sign-in, sync across your devices, your own data.')} accessory="chevron"
          onClick={() => window.open(REPO, '_blank', 'noopener')} />
      </> : user ? <>
        <Row icon="personCircle" iconTint="var(--grey)" title={user.name} subtitle={user.login ? user.login : t('Signed in — data syncs to this profile.')} />
        {user.admin && <Row icon="wrench" iconTint="var(--indigo)" title={t('Admin dashboard')} accessory="chevron" onClick={() => nav('/admin')} />}
        <Row icon="signOut" iconTint="var(--red)" title={t('Sign out')} danger onClick={() => confirmSheet({ title: t('Sign out?'), message: t('Your data is synced to your profile first, then cleared from this device.'), confirmText: t('Sign out'), danger: true, onConfirm: () => { signOut(); nav('/home') } })} />
        <Row icon="shield" iconTint="var(--red)" title={t('Sign out everywhere')} subtitle={t('Ends this profile’s sessions on all your devices.')} danger onClick={signOutEverywhere} />
      </> : <>
        <Row icon="person" iconTint="var(--blue)" title={t('Sign in')} subtitle={t('Use the login and password your admin gave you.')} accessory="chevron"
          onClick={() => useUI.getState().openSheet(close => <PasswordSignIn close={close} />)} />
      </>}
    </Section>
    {!user && !DEMO && !MOBILE && <p className="sect-f" style={{ marginTop: -18, marginBottom: 22 }}>{t('Guest mode — data lives only in this browser.')}</p>}
    </>}

    {page === 'units' && <Section footer={t('Switching the unit offers to convert every stored weight.')}>
      <SelectRow
        icon="globe" iconTint="var(--blue)" title={t('Language')}
        value={S.lang || 'en'} onChange={v => update(s => { s.lang = v })}
        options={Object.entries(LANGS).map(([k, name]) => ({
          value: k, label: name,
          subtitle: INSTR_LANGS.includes(k) ? null : t("Exercise instructions aren't available in this language yet — they stay in English."),
        }))}
      />
      <Row icon="figureStrength" iconTint="var(--teal)" title={t('Body weight in volume')}
        subtitle={t('Pull-ups add your body weight. A belt adds on top. An assistance machine subtracts its help. Records and progression stay as logged.')}>
        <Switch checked={S.volumeBodyweight !== false} onChange={v => update(s => { s.volumeBodyweight = v })} />
      </Row>
      <Row icon="flame" iconTint="var(--orange)" title={t('Warm-ups in volume')}
        subtitle={t('Done warm-ups add to the tonnage. Records and progression stay on the work sets.')}>
        <Switch checked={S.volumeWarmups === true} onChange={v => update(s => { s.volumeWarmups = v })} />
      </Row>
      <Row icon="scale" iconTint="var(--teal)" title={t('Weight unit')}>
        <Segmented className="seg-inline"
          options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]}
          value={S.unit} onChange={v => switchUnit(v)} />
      </Row>
      {/* Display only: one decimal reads fine for plate-loadable numbers, two for anyone whose
          per-side figure lands on .25 or .75, or who loads microplates (issue #139). Nothing is
          stored or rounded differently — lib/format.js fmtNum just prints what is already there. */}
      <Row icon="plate" iconTint="var(--teal)" title={t('Weight decimals')} subtitle={t('How precisely weights are shown.')}>
        <Segmented className="seg-inline"
          options={[{ value: 1, label: t('0.5') }, { value: 2, label: t('0.25') }]}
          value={S.wdec === 2 ? 2 : 1} onChange={v => update(s => { s.wdec = v })} />
      </Row>
    </Section>}

    {page === 'plan' && <>
    <Section>
      {/* Monday or Sunday — the Plan list, the Home strip, the calendar grid and every
          "this week" total follow it. Stored as a getDay() index (see lib/format.js). */}
      <Row icon="calendar" iconTint="var(--orange)" title={t('Week starts on')}>
        <Segmented className="seg-inline"
          options={[{ value: MONDAY, label: t('Monday') }, { value: SUNDAY, label: t('Sunday') }]}
          value={weekStartOf(S)} onChange={v => update(s => { s.weekStart = v })} />
      </Row>
      <Row icon="figureStrength" iconTint="var(--teal)" title={t('Weekly sets per muscle')}
        subtitle={t('The range each muscle aims for this week.')} accessory="chevron" onClick={muscleTargetsSheet} />
      <Row icon="figureStrength" iconTint="var(--green)" title={t('Weekly sets on Home')}
        subtitle={t('One line: the muscle furthest from its range.')}>
        <Switch checked={S.homeMuscleSets === true} onChange={v => update(s => { s.homeMuscleSets = v })} />
      </Row>
      {/* Membership QR codes on Home (views/CheckIn.jsx); off = no Home card, no route. */}
      <Row icon="qr" iconTint="var(--blue)" title={t('Gym check-in')}
        subtitle={t('Show a card on Home with your membership QR codes.')}>
        <Switch checked={isOn(S, 'checkin')} onChange={v => update(s => setModule(s, 'checkin', v))} />
      </Row>
    </Section>

    <YearArchive S={S} />
    </>}

    {page === 'workout' && <Section footer={wakeOK ? t('The screen stays on while a workout is running, so you don’t have to unlock your phone between sets.') : null}>
      {/* The quick weigh-in that opens on Start (sheets.jsx startFlow, issue #137); off skips straight
          to the session. Home and Stats still log weight by hand. */}
      <Row icon="heart" iconTint="var(--pink)" title={t('Daily check-in')}
        subtitle={t('Before a workout: sleep, energy, soreness and stress. Weights stay put unless you choose a lighter day.')}>
        <Switch checked={S.dailyForm === true} onChange={v => update(s => { s.dailyForm = v })} />
      </Row>
      {isOn(S, 'body') && <Row icon="scale" iconTint="var(--green)" title={t('Weigh in before workouts')}
        subtitle={t('Asks for your body weight when a workout starts. Off starts the session straight away.')}>
        <Switch checked={S.weighIn !== false} onChange={v => update(s => { s.weighIn = v })} />
      </Row>}
      {/* One exercise at a time (cards with Prev/Next), the whole session stacked as a
          scrollable list, or that list stripped to just names and set rows (compact).
          Legacy/unknown values read as cards. The running session can override this from
          the workout header's ⋮ menu without changing this default. */}
      <Row icon="list" iconTint="var(--blue)" title={t('Workout view')}>
        <Segmented className="seg-inline"
          options={[{ value: 'cards', label: t('Cards') }, { value: 'list', label: t('List') }, { value: 'compact', label: t('Compact') }]}
          value={['list', 'compact'].includes(S.workoutView) ? S.workoutView : 'cards'}
          onChange={v => update(s => { s.workoutView = v })} />
      </Row>
      <Row icon="minimize" iconTint="var(--teal)" title={t('Collapse completed exercises')}
        subtitle={t('In the list, a finished exercise becomes one line. Tap it to open the sets again.')}>
        <Switch checked={S.collapseCompleted === true} onChange={v => update(s => { s.collapseCompleted = v })} />
      </Row>
      <Row icon="timer" iconTint="var(--orange)" title={t('Rest timer')} value={fmtRest(S.restSec)} accessory="chevron"
        onClick={() => durationSheet({
          title: t('Rest timer'), value: S.restSec, max: REST_MAX, off: t('Off'),
          footer: t('Scroll to 0:00 to turn the rest timer off.'),
          onDone: v => update(s => { s.restSec = v }),
        })} />
      <Row icon="link" iconTint="var(--orange)" title={t('Resistance bands')}
        subtitle={t('Name, colour, and resistance if you know it.')} accessory="chevron" onClick={openBands} />
      <SelectRow icon="timer" iconTint="var(--orange)" title={t('Forgotten workout')}
        subtitle={t('Asks if you are still training after a quiet spell.')}
        value={forgotten.askMin} onChange={v => setForgotten(writeForgotten({ ...forgotten, askMin: Number(v) }))}
        options={[{ value: 0, label: t('Off') }, { value: 30, label: t('30 min') }, { value: 45, label: t('45 min') }, { value: 60, label: t('60 min') }, { value: 90, label: t('90 min') }]} />
      <SelectRow icon="timer" iconTint="var(--grey)" title={t('Then wait')}
        subtitle={t('Silence after the question finishes the workout at the last set plus its rest.')}
        value={forgotten.graceMin} onChange={v => setForgotten(writeForgotten({ ...forgotten, graceMin: Number(v) }))}
        options={[{ value: 2, label: t('2 min') }, { value: 5, label: t('5 min') }, { value: 10, label: t('10 min') }]} />
      <Row icon="camera" iconTint="var(--pink)" title={t('Progress photos')}
        subtitle={t('Kept on this device. Nothing is uploaded.')} accessory="chevron" onClick={() => nav('/photos')} />
      {/* Default for a rest-pause burst added live on a plain set — a planned exercise's own
          "Rest (s)" (in its Intensifier config) overrides this, same as the main rest timer
          is the fallback whenever an exercise has no progression rule of its own. */}
      <Row icon="bolt" iconTint="var(--acc)" title={t('Rest-pause rest')} value={fmtDuration(S.restPauseSec || 15)} accessory="chevron"
        onClick={() => durationSheet({
          title: t('Rest-pause rest'), value: S.restPauseSec || 15, min: REST_PAUSE_MIN, max: REST_PAUSE_MAX,
          footer: t('The short break between the bursts of a rest-pause set.'),
          onDone: v => update(s => { s.restPauseSec = v }),
        })} />
      {(wakeOK || !MOBILE) && (
        <Row icon="sun" iconTint="var(--yellow)" title={t('Keep screen awake')}
          subtitle={wakeOK ? null : t('Not supported in this browser.')}>
          <Switch checked={wakeOK && S.keepAwake !== false} disabled={!wakeOK}
            onChange={v => update(s => { s.keepAwake = v })} />
        </Row>
      )}
      {/* 'full'/'mini' is also what the tap-toggle on the workout animation writes; 'off' hides
          workout media entirely (library, detail sheet and picker thumbs are unaffected).
          Legacy/unknown values read as 'full'. */}
      <Row icon="figureRun" iconTint="var(--green)" title={t('Exercise animations')}>
        <Segmented className="seg-inline"
          options={[{ value: 'full', label: t('Full') }, { value: 'mini', label: t('Small') }, { value: 'off', label: t('Hidden') }]}
          value={S.gifSize === 'mini' || S.gifSize === 'off' ? S.gifSize : 'full'}
          onChange={v => update(s => { s.gifSize = v })} />
      </Row>
      {/* Two names for the same judgement, so the column asks in the scale you already think in.
          The (i) sits before the control — you read it on the way to the choice, not after it. */}
      {isOn(S, 'effort') && <Row icon="target" iconTint="var(--purple)" title={t('Effort per set')}>
        <button className="helpbtn" aria-label={t('What are RIR and RPE?')} onClick={effortHelpSheet}><Icon name="info" /></button>
        <Segmented className="seg-inline"
          options={[{ value: 'none', label: t('Off') }, { value: 'rir', label: t('RIR') }, { value: 'rpe', label: t('RPE') }]}
          value={effortOf(S)} onChange={v => update(s => { s.effort = v; delete s.showRir })} />
      </Row>}
      {/* Each finished set against the same set last time (upstream #907). On unless switched off. */}
      <Row icon="arrowUp" iconTint="var(--green)" title={t('Compare sets with last time')}
        subtitle={t('A small ↑, = or ↓ on each set you finish, in the workout and in History.')}>
        <Switch aria-label={t('Compare sets with last time')} checked={S.setTrend !== false} onChange={v => update(s => { s.setTrend = v })} />
      </Row>
      <Row icon="wrench" iconTint="var(--grey)" title={t('Fine-tuning')} accessory="chevron" onClick={() => open('advanced')} />
    </Section>}

    {page === 'alerts' && <>
    <Section>
      <Row icon="bell" iconTint="var(--pink)" title={t('Sounds')}>
        {/* Turning Sounds on is a tap: unlock the audio context now so a timer that ends before
            the next set check can already sound (iOS, #152). */}
        <Switch checked={!!S.sound} onChange={v => { if (v) unlock(true); update(s => { s.sound = v }) }} />
      </Row>
      {/* iOS only (WebKit's audio-session API, iOS 17+): with it off the ring/silent switch mutes
          the timer. On, the phone treats the timer like a music player — exclusive, and the
          music app is not told it may resume — so it is a choice, off by default (lib/sound.js). */}
      {S.sound && playOnSilentSupported() && (
        <Row icon="bell" iconTint="var(--orange)" title={t('Play sounds when the phone is on silent')}
          subtitle={t('Music playing on this phone stops during a workout and does not resume by itself.')}>
          <Switch checked={!!S.soundOnSilent} onChange={v => update(s => { s.soundOnSilent = v })} />
        </Row>
      )}
      <Row icon="sun" iconTint="var(--yellow)" title={t('Flash screen when timer ends')}>
        <Switch checked={!!S.timerFlash} onChange={v => update(s => { s.timerFlash = v })} />
      </Row>
      <Row icon="chat" iconTint="var(--teal)" title={t('Spoken cues')}
        subtitle={speechSupported()
          ? t('The timer says the next set, ten seconds left, and when the rest is over.')
          : t('This device has no voice to use.')}>
        <Switch checked={S.spokenCues === true} disabled={!speechSupported()}
          onChange={v => { update(s => { s.spokenCues = v }); if (v) speak(sampleCue(S.unit), { ...voiceOpts(S), queue: false }) }} />
      </Row>
      <Row icon="personCircle" iconTint="var(--teal)" title={t('Voice')}
        subtitle={t('The voice, the speed, the pitch, and what it says.')}
        accessory="chevron" onClick={() => open('voice')} />
    </Section>
    {!!S.sound && <OwnSounds />}
    </>}

    {page === 'voice' && <VoiceSettings />}

    {page === 'advanced' && <Section>
      {/* The lean workout screen keeps the sets and one "more" button per exercise; each switch
          brings one of the old always-visible button groups back for people who liked them. */}
      <Row icon="wrench" iconTint="var(--purple)" title={t('Workout controls')} accessory="chevron"
        subtitle={t('Everything hidden here stays one tap away: the ⋯ button of an exercise and the number of a set.')}
        onClick={() => workoutControlsSheet()} />
      <SelectRow icon="calendar" iconTint="var(--teal)" title={t('Deload weeks')}
        subtitle={t('Fewer sets, the same weights. That week does not move your plan.')}
        value={deloadCycleOf(S).every} onChange={v => update(s => setDeloadEvery(s, Number(v)))}
        options={[{ value: 0, label: t('Off') }, ...EVERY_CHOICES.filter(n => n).map(n => ({ value: n, label: t('Every {0} weeks', n) }))]} />
      <Row icon="chartLine" iconTint="var(--blue)" title={t('Suggest a deload')}
        subtitle={t('When your numbers dip two weeks running, and your check-ins say tired if you log them.')}>
        <Switch checked={deloadCycleOf(S).auto} onChange={v => update(s => setDeloadAuto(s, v))} />
      </Row>
      <Row icon="history" iconTint="var(--blue)" title={t('Last time from any session')}
        subtitle={t('Any session of this exercise counts, not only the same number of reps.')}>
        <Switch aria-label={t('Last time from any session')} checked={S.lastAnyReps === true} onChange={v => update(s => { s.lastAnyReps = v })} />
      </Row>
      <Row icon="timer" iconTint="var(--acc)" title={t('Timed holds start by themselves')}
        subtitle={t('Rest ends, then 3, 2, 1, and the hold starts. At zero the set logs itself.')}>
        <Switch aria-label={t('Timed holds start by themselves')} checked={S.autoHolds !== false} onChange={v => update(s => { s.autoHolds = v })} />
      </Row>
    </Section>}

    {page === 'reminders' && <>
      <NotificationsCard S={S} update={update} toast={toast} />
      {MOBILE && <ReminderSounds />}
    </>}

    {page === 'equipment' && <EquipmentCard S={S} update={update} />}

    {page === 'look' && <Section title={t('Appearance')} footer={DEMO || MOBILE ? undefined : t('synced with your profile')}>
      <Row icon="moon" iconTint="var(--indigo)" title={t('Theme')}>
        <Segmented
          className="seg-inline"
          options={[
            { value: 'dark', icon: 'moon', label: t('Dark') },
            { value: 'light', icon: 'sun', label: t('Light') },
            { value: 'system', icon: 'gear', label: t('System') },
          ]}
          value={S.theme || 'dark'}
          onChange={v => update(s => { s.theme = v })}
        />
      </Row>
      {/* Purely how the muscle map is drawn — nothing else in the app reads this. */}
      <Row icon="figureStrength" iconTint="var(--teal)" title={t('Body diagram')}>
        <Segmented
          className="seg-inline"
          options={[{ value: 'male', label: t('Male') }, { value: 'female', label: t('Female') }]}
          value={S.body === 'female' ? 'female' : 'male'}
          onChange={v => update(s => { s.body = v })}
        />
      </Row>
      {isOn(S, 'seasonal') && <div className="lrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingTop: 13, paddingBottom: 14 }}>
        <span className="lrow-t">{t('Decorations')}</span>
        <Segmented
          options={[
            { value: 'auto', label: t('By date') },
            { value: 'always', label: t('Always') },
            { value: 'off', label: t('Off') },
          ]}
          value={S.holidayMode === 'off' || S.holidayMode === 'always' ? S.holidayMode : 'auto'}
          onChange={v => update(s => { s.holidayMode = v })}
        />
        <span className="small dim">{t('By the calendar, the nearest one, or none. A workout is unchanged.')}</span>
      </div>}
      {isOn(S, 'motivation') && <Row icon="flame" iconTint="var(--orange)" title={t('Streak flame')}
        subtitle={t('The picture on the streak, and the color around it.')}
        accessory="chevron" onClick={() => useUI.getState().openSheet(() => <StreakIconPicker />)}>
        <StreakFlame />
      </Row>}
      {isOn(S, 'motivation') && <div className="lrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingTop: 13, paddingBottom: 14 }}>
        <span className="lrow-t">{t('Streak freezes')}</span>
        <Segmented
          className="seg-inline"
          options={[
            { value: 'off', label: t('No freezes') },
            { value: 'gentle', label: t('Gentle') },
            { value: 'generous', label: t('Generous') },
          ]}
          value={currentRule(S)}
          onChange={v => update(s => { setStreakRule(s, v) })}
        />
        <span className="small dim">{t(currentRule(S) === 'off'
          ? 'A missed week starts the streak over.'
          : currentRule(S) === 'gentle'
            ? 'One freeze, earned every four trained weeks. Two missed weeks in a row end it.'
            : 'Up to two freezes, one every four trained weeks.')}</span>
      </div>}
      {isOn(S, 'motivation') && <Row icon="cloud" iconTint="var(--indigo)" title={t('Sick and travel weeks')}
        subtitle={t('A day note saying sick, travelling or injured keeps the streak going.')}>
        <Switch checked={S.streakExcuse !== false} onChange={v => update(s => { if (v) delete s.streakExcuse; else s.streakExcuse = false })} />
      </Row>}
      <AppIconPicker toast={toast} />
      <div className="lrow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12, paddingTop: 13, paddingBottom: 14 }}>
        <span className="lrow-t">{t('Accent color')}</span>
        <div className="swatches">
          {Object.entries(ACCENTS).map(([k, c]) => (
            <button key={k} className={'swatch' + ((S.accent || 'lime') === k ? ' on' : '')}
              style={{ background: c }} onClick={() => update(s => { s.accent = k })} aria-label={k} />
          ))}
        </div>
      </div>
    </Section>}

    {page === 'modules' && <ModulesPage S={S} update={update} />}

    {page === 'data' && <>
    {/* ---------- data: fill it, bring things over, back it up, wipe it ---------- */}
    <Section title={t('Data')}>
      <Row icon="sparkles" iconTint="var(--acc)" title={t('Load starter plan')} accessory="chevron" onClick={starterPlanSheet} />
      <Row icon="shuffle" iconTint="var(--teal)" data-tour="data-apps" title={t('Import from another app')}
        subtitle={t('FitNotes, Strong, Hevy — or body weight from Apple Health')}
        accessory="chevron" onClick={() => importRef.current.click()} />
      <Row icon="key" iconTint="var(--teal)" title={t('Import from Hevy')}
        subtitle={t('Pull your history with a Hevy Pro API key')}
        accessory="chevron" onClick={importFromHevy} />
      <Row icon="upload" iconTint="var(--blue)" data-tour="data-import" title={t('Import backup')} accessory="chevron" onClick={() => fileRef.current.click()} />
      <Row icon="download" iconTint="var(--blue)" data-tour="data-export" title={t('Export backup (JSON)')} accessory="chevron" onClick={doExport} />
      <Row icon="list" iconTint="var(--blue)" title={t('Export as spreadsheet (CSV)')}
        subtitle={t('The whole journal as a table. The backup file is separate.')}
        accessory="chevron" onClick={csvExportSheet} />
      {MOBILE && <Row icon="history" iconTint="var(--blue)" data-tour="data-auto" title={t('Auto-backup on changes')}
        subtitle={t('Saves a dated copy to the Documents folder after finishing a workout or editing a routine — point a sync app at it, or copy it out by hand.')}>
        <Switch checked={!!S.autoBackup} onChange={v => update(s => { s.autoBackup = v })} />
      </Row>}
      <Row icon="trash" iconTint="var(--red)" title={t('Reset everything')} danger onClick={resetEverything} />
    </Section>
    <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={doImport} />
    {/* Reset after reading so picking the same file twice still fires onChange. */}
    <input ref={importRef} type="file" accept=".csv,.xml,text/csv,text/xml" style={{ display: 'none' }}
      onChange={ev => { const f = ev.target.files[0]; if (f) importFromApp(f); ev.target.value = '' }} />

    {/* "Add to Home screen" makes no sense inside the native app */}
    {!MOBILE && <Section title={t('Tip')}>
      <Row icon="lightbulb" iconTint="var(--yellow)"
        title={IS_ANDROID ? t('In Chrome: ⋮ menu → Add to Home screen') : t('In Safari: Share → Add to Home Screen')}
        subtitle={t('to install openGym as a full-screen app.') + ' ' + (user ? t('Your data syncs with your profile — sign in anywhere to see it.') : t('Guest data stays on this device — export a backup now and then!'))} />
    </Section>}
    </>}

    {page === 'about' && <>
    {/* ---------- updates: the last thing on the page, so keeping openGym current is one tap ----------
        On Android the row is always there — it checks on demand and installs when a release is
        newer (checksum verified, see onUpdateRowClick). On the web the app updates with its
        server, so the row points at the APK for the phone instead. iOS has no APK: nothing. */}
    {(!MOBILE || android) && <Section title={t('Updates')}
      footer={MOBILE ? t('Releases are checked on GitHub. The download is verified against its checksum before the installer opens.') : t('The web app updates together with your server. The Android app installs its own updates from here.')}>
      {MOBILE
        ? <Row icon="download" iconTint="var(--acc)"
            title={updateInfo?.hasUpdate ? t('Update to openGym v{0}', updateInfo.latestVersion) : t('Check for updates')}
            subtitle={checking ? t('Checking…') : t('You have v{0}', __APP_VERSION__)}
            accessory="chevron"
            onClick={() => (updateInfo?.hasUpdate ? onUpdateRowClick() : checkNow())} />
        : <Row icon="download" iconTint="var(--acc)" title={t('Get the Android app')}
            subtitle={t('Download the APK from GitHub')} accessory="chevron"
            onClick={() => window.open(RELEASES_PAGE, '_blank', 'noopener')} />}
    </Section>}

    <Section title={t('Tutorials')}>
      <Row icon="sparkles" iconTint="var(--acc)" title={t('Want a 1-minute tour?')}
        subtitle={t('We’ll point at the good bits on the real screens. Bail out anytime.')}
        accessory="chevron" onClick={() => {
          if (S.active) { toast(t('Finish your workout first, then the tour is all yours.')); return }
          startTour(null, 'tour')
        }} />
      {TUTORIALS.map(f => {
        const [title, sub] = TUTORIAL_COPY[f]()
        const icon = f === 'plan' ? 'calendar' : f === 'custom' ? 'plus' : f === 'edit' ? 'pencil' : 'folder'
        return <Row key={f} icon={icon} title={title} subtitle={sub} accessory="chevron" onClick={() => {
          if (S.active) { toast(t('Finish your workout first, then the tour is all yours.')); return }
          startTour(null, f)
        }} />
      })}
    </Section>

    {/* The version, at the bottom of Settings — which is where the support template has been
        telling people to look for it, and where it was not. On the phone build there is no
        address bar and no about box, so without this there is no way to tell which build you
        are running, or whether an update actually installed. */}
    <div className="dim small" style={{ textAlign: 'center', marginTop: 4, lineHeight: 1.6 }}>
      openGym v{__APP_VERSION__} · {t('free & open source (AGPL v3)')}<br />
      <a href="https://github.com/Dizel69/Gym" target="_blank" rel="noopener">source code</a> · exercise data: hasaneyldrm/exercises-dataset (MIT)<br />
      exercise images and animations © <a href="https://gymvisual.com/" target="_blank" rel="noopener">Gym visual</a>
    </div>
    </>}
  </div>
}

// The whole point is that the two scales are one judgement counted from opposite ends, and a
// paragraph is a bad way to say that — the conversion table shows it in one look. Reading down
// a column is the answer to "what do I put here", so the numbers get their own aligned columns.
const EFFORT_ROWS = [
  ['0', '10', 'Nothing left — went to failure'],
  ['1', '9', 'One more rep in the tank'],
  ['2', '8', 'Two more reps'],
  ['3', '7', 'Three more reps'],
  ['4+', '≤6', 'Easy — warm-up territory'],
]
// RIR 2 / RPE 8: the row a working set usually lands on — the anchor the others are read
// against. Not where the stepper starts; + walks up from the bottom of the scale.
const EFFORT_TYPICAL = 2

// Settings → During a workout → Workout controls. S.wc overlays DEF.wc, so a profile from
// before this setting existed reads as the lean default.
function WorkoutControlsSheet() {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const wc = workoutControls(S)
  const set = (k, v) => update(s => { s.wc = { ...workoutControls(s), [k]: v } })
  return <>
    <h3>{t('Workout controls')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>{t('Everything hidden here stays one tap away: the ⋯ button of an exercise and the number of a set.')}</div>
    <Section>
      <Row icon="plus" iconTint="var(--acc)" title={t('Weight and reps buttons')} subtitle={t('Off: tap the number and type it')}>
        <Switch checked={wc.steppers} onChange={v => set('steppers', v)} />
      </Row>
      <Row icon="bolt" iconTint="var(--orange)" title={t('Drop and burst shortcuts on every set')}>
        <Switch checked={wc.setShortcuts} onChange={v => set('setShortcuts', v)} />
      </Row>
      <Row icon="link" iconTint="var(--blue)" title={t('Superset buttons in the exercise header')}>
        <Switch checked={wc.pairButtons} onChange={v => set('pairButtons', v)} />
      </Row>
      <Row icon="shuffle" iconTint="var(--teal)" title={t('Move, swap and remove buttons below the exercise')}>
        <Switch checked={wc.exerciseButtons} onChange={v => set('exerciseButtons', v)} />
      </Row>
    </Section>
  </>
}
function workoutControlsSheet() {
  useUI.getState().openSheet(() => <WorkoutControlsSheet />)
}

// Download progress sheet — receives a ref callback that exposes a (received, total) setter.
// Uses forwardRef so the caller can push byte counts in without re-rendering the whole Settings tree.
const DownloadProgress = forwardRef(function DownloadProgress(_, ref) {
  const [pct, setPct] = useState(0)
  const [text, setText] = useState(t('Starting download…'))
  // Expose a setter the caller can invoke directly
  if (ref) ref(function update(received, total) {
    if (total > 0) {
      const p = Math.min(100, Math.round((received / total) * 100))
      setPct(p)
      setText(t('{0} %', p))
    } else {
      setText(t('{0} MB', (received / 1_000_000).toFixed(1)))
    }
  })
  return (
    <div style={{ textAlign: 'center', padding: '8px 0' }}>
      <h3>{t('Downloading update…')}</h3>
      <div style={{ margin: '16px 0', height: 6, borderRadius: 3, background: 'var(--fill-3)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: pct + '%', background: 'var(--acc)', borderRadius: 3, transition: 'width .2s' }} />
      </div>
      <div className="muted small">{text}</div>
    </div>
  )
})

function effortHelpSheet() {
  useUI.getState().openSheet(close => <>
    <h3>{t('Effort per set')}</h3>
    <div className="muted small" style={{ lineHeight: 1.5 }}>
      {t('How hard a set was, logged next to weight and reps. Two scales for the same judgement, counted from opposite ends.')}
    </div>
    <div className="efftbl">
      <div className="r hd"><span className="n">{t('RIR')}</span><span className="n">{t('RPE')}</span><span className="f">{t('How it felt')}</span></div>
      {EFFORT_ROWS.map(([rir, rpe, feel], i) => (
        <div key={rir} className={'r' + (i === EFFORT_TYPICAL ? ' on' : '')}>
          <span className="n">{rir}</span><span className="n">{rpe}</span><span className="f">{t(feel)}</span>
        </div>
      ))}
    </div>
    <div className="dim small" style={{ lineHeight: 1.5, display: 'grid', gap: 8 }}>
      <div>{t('RIR counts the reps you left; RPE reads the same effort off a 10-point scale — so RPE ≈ 10 − RIR. Pick the one you already think in.')}</div>
      <div>{t('The highlighted row is where most working sets land. Sets you have already logged keep their own scale, and nothing else reads the value — progression and estimated 1RM are unaffected.')}</div>
    </div>
    <div style={{ height: 8 }} />
  </>)
}

function NotificationsCard({ S, update, toast }) {
  if (MOBILE) return <MobileReminderCard S={S} update={update} toast={toast} />
  return <PushCard S={S} update={update} toast={toast} />
}

// Mobile build: the reminder is a native local notification scheduled on planned weekdays —
// no push server involved. The schedule itself is (re)synced by the store on every persist;
// this card only owns the OS permission prompt when the switch turns on.
function MobileReminderCard({ S, update, toast }) {
  const setReminder = patch => update(s => { s.reminder = { ...(s.reminder || DEF.reminder), ...patch, tz: localTZ() } })
  const toggle = async () => {
    const on = !S.reminder?.on
    if (on) {
      const ok = await syncReminder({ ...S, reminder: { ...(S.reminder || DEF.reminder), on: true } }, true)
      if (!ok) { toast(t('Could not change notification settings')); return }
    }
    setReminder({ on })
  }
  return (
    <Section title={t('Notifications')}
      footer={[
        t('The rest timer notifies you when it ends, even in another app.'),
        S.reminder?.on ? t('Reminds you at this time on days that have a routine planned.') : null,
      ].filter(Boolean).join(' ')}>
      <Row icon="calendar" iconTint="var(--orange)" title={t('Workout day reminder')}>
        <Switch checked={!!S.reminder?.on} onChange={toggle} />
      </Row>
      {S.reminder?.on && (
        <Row icon="clock" iconTint="var(--purple)" title={t('Reminder time')}>
          <input type="time" className="timef" value={S.reminder?.time || DEF.reminder.time}
            onChange={e => setReminder({ time: e.target.value })} />
        </Row>
      )}
    </Section>
  )
}

function PushCard({ S, update, toast }) {
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const supported = pushSupported()

  // "On" means the server holds this browser's subscription, not merely that the browser has
  // one: a row the instance dropped (dead send, rebuilt db.json) left the switch on with nothing
  // ever arriving. syncPushSubscription re-registers on the way; if the server cannot be asked
  // (offline), the browser's side is the best answer available.
  useEffect(() => {
    if (!supported) return
    let gone = false
    syncPushSubscription()
      .then(ok => { if (!gone) setOn(ok) })
      .catch(() => navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => { if (!gone) setOn(!!sub) }).catch(() => {}))
    return () => { gone = true }
  }, [supported])

  const toggle = async v => {
    setBusy(true)
    try {
      if (!v) { await disablePush(); setOn(false); toast(t('Notifications off')) }
      else { await enablePush(); setOn(true); toast(t('Notifications on')) }
    } catch (e) { toast(e.message || t('Could not change notification settings')) }
    setBusy(false)
  }
  const test = async () => {
    try { await sendTestPush(); toast(t('Test sent — should arrive any second')) }
    catch (e) { toast(e.message || t('Test failed')) }
  }

  if (!supported) return (
    <Section title={t('Notifications')}>
      <Row icon="bellSlash" iconTint="var(--grey)" title={t('Not supported in this browser.')} />
    </Section>
  )

  return <>
    <Section
      title={t('Notifications')}
      footer={on && S.reminder?.on
        ? t("Only sent on days you have a routine planned and haven't logged a workout yet.") +
          (S.reminder?.tz ? ' ' + t('Timezone: {0} (auto-detected, updates if you travel).', S.reminder.tz) : '')
        : null}
    >
      <Row icon="bell" iconTint="var(--red)" title={t('Push notifications')} subtitle={t('Rest-timer alerts, even if openGym is closed.')}>
        <Switch checked={on} disabled={busy} onChange={toggle} />
      </Row>
      {on && (
        <Row icon="calendar" iconTint="var(--orange)" title={t('Workout day reminder')}>
          <Switch checked={!!S.reminder?.on} onChange={() => update(s => { s.reminder = { ...(s.reminder || DEF.reminder), on: !s.reminder?.on, tz: localTZ() } })} />
        </Row>
      )}
      {on && S.reminder?.on && (
        <Row icon="clock" iconTint="var(--purple)" title={t('Reminder time')}>
          <input type="time" className="timef" value={S.reminder?.time || DEF.reminder.time}
            onChange={e => update(s => { s.reminder = { ...(s.reminder || DEF.reminder), time: e.target.value, tz: localTZ() } })} />
        </Row>
      )}
    </Section>
    {on && <div style={{ marginTop: -12, marginBottom: 22 }}><Button size="sm" icon="bell" onClick={test}>{t('Send test notification')}</Button></div>}
  </>
}

// Equipment profiles ("Home", "Gym", ...) — each an id/name/eq-list; the active one filters
// the Library, exercise picker, and flags routine entries that need something outside it
// (see lib/equipment.js). Purely local/synced state — no server changes needed.
function EquipmentCard({ S, update }) {
  const profiles = S.equipProfiles || []
  const remove = p => confirmSheet({
    title: t('Delete profile?'), message: t('"{0}" and its equipment list will be removed.', p.name),
    confirmText: t('Delete'), danger: true,
    onConfirm: () => update(s => {
      s.equipProfiles = (s.equipProfiles || []).filter(x => x.id !== p.id)
      if (s.activeEquipId === p.id) s.activeEquipId = (s.equipProfiles[0] && s.equipProfiles[0].id) || null
    }),
  })
  return <Section title={t('Equipment')} footer={t('Filters the exercise library and picker, and flags routine exercises that need something you don’t have in the active profile.')}>
    {profiles.length > 0 && <Row icon="dumbbell" iconTint="var(--acc)" title={t('Filter by equipment')}>
      <Switch checked={!!S.equipFilterOn} onChange={v => update(s => { s.equipFilterOn = v })} />
    </Row>}
    {profiles.length > 0 && <SelectRow icon="list" iconTint="var(--blue)" title={t('Active profile')}
      value={S.activeEquipId || ''} onChange={v => update(s => { s.activeEquipId = v })}
      options={profiles.map(p => ({ value: p.id, label: p.name }))} />}
    {profiles.map(p => (
      <Row key={p.id} icon="dumbbell" iconTint="var(--teal)" title={p.name}
        subtitle={t('{0} equipment types', p.equipment.length)} accessory="chevron"
        onClick={() => equipmentProfileSheet(p)}>
        <button className="iconbtn" aria-label={t('Delete')} onClick={ev => { ev.stopPropagation(); remove(p) }}><Icon name="trash" /></button>
      </Row>
    ))}
    <Row icon="plus" iconTint="var(--acc)" title={t('Add equipment profile')} accessory="chevron" onClick={() => equipmentProfileSheet(null)} />
  </Section>
}

// Lets the mobile app's "connect to my server" mode (lib/remote.js) authenticate without a
// WebAuthn ceremony of its own — the code is minted here, from an already signed-in session,
// and redeemed by the app for a bearer token. See /api/pair/create in api/server.js.
function PairSheet({ close }) {
  const [code, setCode] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { api('/api/pair/create', { method: 'POST', body: '{}' }).then(r => setCode(r.code)).catch(e => setErr(e.message || t('Could not generate a code'))) }, [])
  return <>
    <h3>{t('Pair the mobile app')}</h3>
    <div className="muted small" style={{ marginBottom: 14 }}>
      {t('On the openGym app, choose “Connect to my server”, then enter this address and the code below. It expires in 5 minutes.')}
    </div>
    {err ? <div className="dim small">{err}</div> : (
      <div className="card" style={{ textAlign: 'center', fontSize: 30, fontWeight: 700, letterSpacing: '.16em', padding: '18px 0' }}>
        {code || '········'}
      </div>
    )}
    <div style={{ height: 12 }} />
    <Button onClick={close}>{t('Done')}</Button>
  </>
}

// The same registration as the sign-in screen's, reached from Settings instead. It asks for
// the invite code on the same terms: an invite-only instance rejects a registration without
// one, so a form that cannot collect it is a form that cannot succeed.
function PasswordSignIn({ close }) {
  const { setUser, adoptProfile } = useStore()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    if (!login.trim() || !password) { useUI.getState().toast(t('Enter your login and password')); return }
    setBusy(true)
    try {
      const data = await api('/api/password/login', { method: 'POST', body: JSON.stringify({ login: login.trim(), password }) })
      setUser(data.user)
      await adoptProfile(askAddDeviceData)
      close()
      useUI.getState().toast(t('Welcome back, {0}', data.user.name))
    } catch (e) { useUI.getState().toast(e.message || t('Sign-in failed')) }
    finally { setBusy(false) }
  }
  return <>
    <h3>{t('Sign in')}</h3>
    <input className="input" placeholder={t('Login')} maxLength={32} value={login} autoCapitalize="none" autoCorrect="off" onChange={e => setLogin(e.target.value)} />
    <div style={{ height: 10 }} />
    <input className="input" type="password" placeholder={t('Password')} value={password} autoCapitalize="none" onChange={e => setPassword(e.target.value)} />
    <div style={{ height: 12 }} />
    <Button variant="primary" onClick={go} disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</Button>
  </>
}

function RegisterInline({ close, setUser, pushState, pullState, toast }) {
  const nameRef = useRef(null)
  const [code, setCode] = useState('')
  const [inviteOnly, setInviteOnly] = useState(false)
  useEffect(() => { api('/api/config').then(c => setInviteOnly(!!c.invite_only)).catch(() => {}) }, [])
  const go = async () => {
    const n = (nameRef.current.value || '').trim()
    if (!n) { toast(t('Enter a name')); return }
    if (inviteOnly && !code.trim()) { toast(t('An invite code is required')); return }
    try {
      const u = await passkeyRegister(n, code.trim()); setUser(u); close()
      if (hasData(useStore.getState().S)) { await pushState(); toast(t('Profile created — data moved into it')) }
      else { await pullState(); toast(t('Welcome, {0}', u.name)) }
    } catch (e) { if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') toast(e.message || t('Registration failed')) }
  }
  return <>
    <h3>{t('Create your profile')}</h3>
    <div className="muted small" style={{ marginBottom: 14 }}>{t('Pick a name, then confirm with your device.')}</div>
    <TextField ref={nameRef} placeholder={t('Your name')} maxLength={40} />
    {inviteOnly && <>
      <div style={{ height: 10 }} />
      <input className="input" placeholder={t('Invite code')} maxLength={40} value={code}
        onChange={e => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: '.14em', fontWeight: 600, textAlign: 'center' }} />
      <div className="dim small" style={{ marginTop: 6 }}>{t('This app is invite-only — enter the code you were given.')}</div>
    </>}
    <div style={{ height: 12 }} /><Button variant="primary" onClick={go}>{t('Create passkey')}</Button>
  </>
}

function BandEditor({ close }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const [name, setName] = useState('')
  const [kg, setKg] = useState('')
  const [color, setColor] = useState(BAND_COLORS[0])
  const bands = bandsOf(S)
  const add = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    update(s => {
      const list = bandsOf(s)
      if (list.length >= 12) return
      const row = { id: newBandId(list), name: trimmed.slice(0, 24), color }
      const n = Number(String(kg).replace(',', '.'))
      if (n > 0) row.kg = Math.round(n * 100) / 100
      s.bands = [...list, row]
    })
    setName('')
    setKg('')
  }
  return <>
    <h3>{t('Resistance bands')}</h3>
    <p className="muted small">{t('Lightest first. A set can name up to four.')}</p>
    {!bands.length && <Button onClick={() => update(s => { s.bands = starterBands() })}>{t('Use the usual five')}</Button>}
    <div className="list">
      {bands.map(b => <div key={b.id} className="item">
        <span style={{ width: 14, height: 14, borderRadius: 99, background: b.color, display: 'inline-block' }} />
        <div className="grow">{b.name}{b.kg ? ` · ${b.kg} kg` : ''}</div>
        <button className="iconbtn" aria-label={t('Delete')} onClick={() => update(s => { s.bands = bandsOf(s).filter(x => x.id !== b.id) })}><Icon name="xmark" /></button>
      </div>)}
    </div>
    <input className="input" placeholder={t('Name')} value={name} maxLength={24} onChange={e => setName(e.target.value)} />
    <div className="row" style={{ gap: 6, margin: '8px 0' }}>
      {BAND_COLORS.map(c => <button key={c} type="button" aria-label={c} onClick={() => setColor(c)} style={{ width: 22, height: 22, borderRadius: 99, background: c, border: color === c ? '2px solid var(--text)' : '2px solid transparent' }} />)}
    </div>
    <input className="input" placeholder={t('Resistance, kg')} value={kg} onChange={e => setKg(e.target.value)} inputMode="decimal" />
    <div style={{ height: 12 }} />
    <Button variant="primary" onClick={add}>{t('Add')}</Button>
    <Button variant="ghost" onClick={close}>{t('Close')}</Button>
  </>
}
