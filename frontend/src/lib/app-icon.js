// The home-screen icon of the Android app. The phone keeps the choice (AppIconPlugin).
// Nothing is written into the synced profile, so two phones can wear different icons.
// A browser has no icon to change: this answers null and the row only explains itself.
import { MOBILE } from './mobile.js'
import { APP_ICON_IDS } from './app-icon-variants.js'

let pluginP = null
const iconPlugin = () => pluginP || (pluginP = (async () => {
  if (!MOBILE) return null
  const { registerPlugin } = await import('@capacitor/core')
  return { p: registerPlugin('AppIcon') }
})().catch(() => null))

/** { name } of the icon on the home screen, or null when this is not the Android app. */
export async function appIconState() {
  try {
    const w = await iconPlugin()
    if (!w) return null
    const r = await w.p.getIcon()
    if (!r || !r.supported) return null
    return { name: APP_ICON_IDS.includes(r.name) ? r.name : 'default' }
  } catch {
    return null
  }
}

/** Switches the icon. `later` on Android: the launcher takes it once the app is in the background. */
export async function setAppIcon(name) {
  if (!APP_ICON_IDS.includes(name)) throw new Error('unknown icon')
  const w = await iconPlugin()
  if (!w) throw new Error('no app icon plugin')
  const r = await w.p.setIcon({ name })
  return { name: r?.name || name, later: !!r?.later }
}
