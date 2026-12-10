// "Export as spreadsheet (CSV)": pick a stretch of days, then the workouts (one row per set)
// or body weight and measurements (one row per reading). The phone hands the file to the
// share sheet, the browser downloads it. This is not the JSON backup.
import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import { todayISO, fmtDate } from '../lib/format.js'
import { workoutsCSV, bodyCSV, csvCounts, csvRange } from '../lib/export-csv.js'
import { MOBILE, shareExport } from '../lib/mobile.js'
import { Button, Segmented, Row } from './ui.jsx'

/** Save a text file: the share sheet on the phone, a download on the web. */
export async function saveCSV(text, name) {
  if (MOBILE) { await shareExport(text, name); return }
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

export function CsvExportSheet({ close }) {
  const S = useStore(s => s.S)
  const toast = useUI(s => s.toast)
  const today = todayISO()
  const [range, setRange] = useState('all')
  const [from, setFrom] = useState(() => csvRange('4w', { today }).from)
  const [to, setTo] = useState(today)
  const r = csvRange(range, { from, to, today })
  const counts = csvCounts(S, r)
  const save = async (kind) => {
    const st = useStore.getState().S
    const text = kind === 'body' ? bodyCSV(st, r) : workoutsCSV(st, r)
    const name = 'opengym-' + (kind === 'body' ? 'body' : 'workouts') + '-' + today + '.csv'
    close()
    try { await saveCSV(text, name); toast?.(t('CSV exported')) } catch (e) { /* share sheet dismissed */ }
  }
  const span = range === 'all' ? t('All')
    : r.from && r.from === r.to ? fmtDate(r.from, true, true)
    : (r.from ? fmtDate(r.from, false, true) + ' – ' + fmtDate(r.to, false, true) : '')
  return <>
    <h3>{t('Export as spreadsheet (CSV)')}</h3>
    <div className="muted small" style={{ marginBottom: 12 }}>
      {t('One row per set, for Excel, Sheets or your coach. This is not the backup: Import backup still wants the JSON file.')}
    </div>
    <Segmented value={range} onChange={setRange} options={[
      { value: 'all', label: t('All') },
      { value: '3m', label: t('3 months') },
      { value: '4w', label: t('4 weeks') },
      { value: 'custom', label: t('Custom') },
    ]} />
    {range === 'custom' && <div style={{ marginTop: 10 }}>
      <Row icon="calendar" title={t('From')}>
        <input type="date" className="timef" aria-label={t('From')} value={from || ''} max={to || today} onChange={e => setFrom(e.target.value)} />
      </Row>
      <Row icon="calendar" title={t('To')}>
        <input type="date" className="timef" aria-label={t('To')} value={to || ''} min={from || undefined} max={today} onChange={e => setTo(e.target.value)} />
      </Row>
    </div>}
    <div className="small dim" style={{ margin: '10px 2px 14px' }} data-csv-summary>{span}</div>
    <Button variant="primary" icon="download" onClick={() => save('workouts')}>{t('Workouts (CSV)')}</Button>
    <div className="small dim" style={{ margin: '4px 2px 12px' }} data-csv-count="workouts">
      {t('{0} workouts · {1} sets', counts.workouts, counts.sets)}
    </div>
    <Button icon="download" onClick={() => save('body')}>{t('Body weight & measurements (CSV)')}</Button>
    <div className="small dim" style={{ margin: '4px 2px 0' }} data-csv-count="body">
      {t('{0} weigh-ins', counts.weighIns) + (counts.measurements ? ' · ' + t('{0} measurements', counts.measurements) : '')}
    </div>
  </>
}

export const csvExportSheet = () => useUI.getState().openSheet(close => <CsvExportSheet close={close} />)
