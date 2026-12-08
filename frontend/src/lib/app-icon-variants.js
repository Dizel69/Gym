// The home-screen icons a phone can switch to (Settings → Look & Home → App icon). The ids
// match the launcher aliases in AndroidManifest.xml. `bg` and `fg` are the preview colours.

export const APP_ICON_VARIANTS = [
  { id: 'default', name: 'Original', bg: '#0c0e12', fg: '#a3e635', android: 'IconDefault' },
  { id: 'light', name: 'Light', bg: '#ffffff', fg: '#65a30d', android: 'IconLight' },
  { id: 'mono', name: 'Mono', bg: '#0c0e12', fg: '#f2f2f7', android: 'IconMono' },
  { id: 'neon', name: 'Green', bg: '#a3e635', fg: '#0c0e12', android: 'IconNeon' },
  { id: 'sky', name: 'Blue', bg: '#0a84ff', fg: '#ffffff', android: 'IconSky' },
  { id: 'orange', name: 'Orange', bg: '#ff9f0a', fg: '#0c0e12', android: 'IconOrange' },
  { id: 'pink', name: 'Pink', bg: '#ff375f', fg: '#ffffff', android: 'IconPink' },
  { id: 'violet', name: 'Purple', bg: '#bf5af2', fg: '#ffffff', android: 'IconViolet' },
  { id: 'halloween', name: 'Halloween', bg: '#0d0517', fg: '#ff7a1a', android: 'IconHalloween' },
  { id: 'christmas', name: 'Christmas', bg: '#070b16', fg: '#e23b3b', android: 'IconChristmas', months: [12] },
]

export const APP_ICON_IDS = APP_ICON_VARIANTS.map(v => v.id)

/** All but a seasonal icon outside its months, unless that one is already on the home screen. */
export const offeredIcons = (now, current) => APP_ICON_VARIANTS.filter(v =>
  !v.months || v.id === current || v.months.includes(now.getMonth() + 1))
