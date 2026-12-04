// How Settings arrives. Opening it, or a page inside it, slides in from the right.
// Going back (the browser's back, Android's back, the button that calls history) slides
// the parent in from the left. Every other route keeps the soft fade.
export function pageMotion(from, to, navType) {
  if (!from || from === to) return 'fade'
  const settings = p => p === '/settings' || p.startsWith('/settings/')
  if (!settings(from) && !settings(to)) return 'fade'
  const upper = from.startsWith(to.endsWith('/') ? to : to + '/')
  if (settings(to) && !settings(from) && navType !== 'POP') return 'push'
  if (settings(from) && !settings(to) && navType === 'POP') return 'pop'
  // A page inside settings, including Fine-tuning, which is not a longer URL than Workout.
  if (settings(from) && settings(to) && navType !== 'POP' && !upper) return 'push'
  if (settings(from) && settings(to) && navType === 'POP') return 'pop'
  return 'fade'
}
