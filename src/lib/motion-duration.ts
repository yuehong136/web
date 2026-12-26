/** A motion token in milliseconds, for what is not animated by CSS. The
 * production build writes the tokens in seconds: `200ms` is `.2s` there. */
export function motionDuration(token: `--motion-${string}`) {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim()
  return (parseFloat(value) || 0) * (value.endsWith('ms') ? 1 : 1000)
}
