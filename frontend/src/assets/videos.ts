/**
 * Films of Bushaashe Garuwa.
 *
 * THE HERO FILM (the silent film behind the home page title)
 * Thirteen shots of three seconds, a perfect loop that begins on the main gate,
 * 3:2 like the photographs, without words. To replace it:
 * 1. Put the originals in  media-originals/video/  as hero-film-wide.mp4
 *    (computers) and hero-film-phone.mp4 (phones and tablets)
 * 2. Run:  pnpm video      → writes the small web copies to src/assets/video/
 * 3. When the shots change, change `shots` below: the place named on the film
 *    follows it, and the first one is the still shown until the film plays
 * Visitors with slow or saved data, or who asked for less motion, see the photo
 * slideshow instead (lib/heroVideo.ts); so does everyone once staff add slides
 * of their own to the home page.
 *
 * THE MAIN FILM (the 1–2 minute story film)
 * Upload it to the Bushaashe Garuwa YouTube channel and put its id in `story`,
 * for example  https://www.youtube.com/watch?v=ABC123xyz  →  story: 'ABC123xyz'
 * A long film in the repository would slow the whole website down.
 */
import type { PhotoKey } from './photos';
import filmPhone from './video/hero-film-phone.mp4';
import filmWide from './video/hero-film-wide.mp4';

export const heroFilm = {
  wide: filmWide,
  phone: filmPhone,
  /** how long each shot stays, in seconds */
  shotSeconds: 3,
  /** what each shot shows, in order */
  shots: [
    'gate', 'home', 'house', 'meeshsho', 'zigba', 'garedewMemorial', 'rockFountain',
    'fishPond', 'crocodilePond', 'horses', 'horseRiding', 'gifaataa1', 'gifaataa2',
  ] satisfies PhotoKey[] as PhotoKey[],
};

export const videos = {
  /** Poster frame shown before the film plays; falls back to a photo */
  storyPoster: undefined as string | undefined,
  /** YouTube id of the story film, e.g. 'ABC123xyz' */
  story: undefined as string | undefined,
};

export const hasStoryFilm = () => Boolean(videos.story);
