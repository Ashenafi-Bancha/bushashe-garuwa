/**
 * Whether this visitor gets the film on the home page.
 *
 * Not when they asked for less motion, when the phone is saving data, or on a
 * slow connection: the photo slideshow is the better opening there.
 */
export function heroFilmSuits(): boolean {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  type Connection = { saveData?: boolean; effectiveType?: string };
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (connection?.saveData) return false;
  return !connection?.effectiveType || connection.effectiveType === '4g';
}
