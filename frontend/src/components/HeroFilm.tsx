import { useEffect, useRef, useState } from 'react';
import { photos, picture } from '../assets/photos';
import { heroFilm } from '../assets/videos';
import { useI18n } from '../i18n/I18nProvider';
import { wol } from '../lib/wolaitaWords';

const { shots, shotSeconds } = heroFilm;

/**
 * The film that opens the home page. Its first picture is shown as a photograph
 * at once; the film is fetched when the page has settled and takes over without
 * a jump. It rests while it is out of sight, and a visitor can pause it or go on
 * to the next place (on phones also with a swipe). When it cannot play (an iPhone
 * saving its battery, a broken connection) `onFail` brings the photo slides back.
 */
export default function HeroFilm({ onFail }: { onFail: () => void }) {
  const { t } = useI18n();
  const h = t.home.hero;
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [shot, setShot] = useState(0);
  const touchX = useRef<number | null>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  const [src] = useState(() => (window.matchMedia('(min-width: 1024px)').matches ? heroFilm.wide : heroFilm.phone));

  // the photograph, the words and the fonts first, then the film
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const start = () => { timer = setTimeout(() => setReady(true), 600); };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      window.removeEventListener('load', start);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const seen = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)));
    seen.observe(el);
    return () => seen.disconnect();
  }, [ready]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (paused || !inView) return el.pause();
    // phones only start a film by themselves when it is silent
    el.muted = true;
    el.play().catch((error: unknown) => {
      if ((error as DOMException)?.name === 'NotAllowedError') fail.current();
    });
  }, [ready, paused, inView]);

  const goTo = (next: number) => {
    const el = video.current;
    if (!el || !playing) return;
    const n = (next + shots.length) % shots.length;
    // just after the cut, where the new place already fills the picture
    el.currentTime = n * shotSeconds + (n === 0 ? 0 : 0.45);
    setShot(n);
  };

  return (
    <>
      <div
        className="hero-slide hero-slide-first"
        onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          touchX.current = null;
          const end = e.changedTouches[0]?.clientX;
          if (start === null || end === undefined || Math.abs(end - start) < 50) return;
          goTo(shot + (end < start ? 1 : -1));
        }}
      >
        <img {...picture(photos[shots[0]!])} alt={t.photos[shots[0]!]} fetchPriority="high" className="relative w-full h-full object-cover" />
        {ready && (
          <video
            ref={video}
            src={src}
            muted
            loop
            playsInline
            disablePictureInPicture
            preload="auto"
            aria-hidden="true"
            tabIndex={-1}
            onPlaying={() => setPlaying(true)}
            onTimeUpdate={(e) => setShot(Math.min(shots.length - 1, Math.floor(e.currentTarget.currentTime / shotSeconds)))}
            onError={() => fail.current()}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${playing ? 'opacity-100' : 'opacity-0'}`}
          />
        )}
      </div>

      {/* the place in the picture, pause, and the way to the next one */}
      <div className="absolute z-[4] right-3 bottom-3 sm:right-5 sm:bottom-5 lg:right-8 lg:bottom-8 flex items-center gap-2">
        {playing && (
          <span className="hero-count hidden lg:flex" aria-hidden="true">
            {String(shot + 1).padStart(2, '0')}
            <i><b key={shot} style={{ animationDuration: `${shotSeconds}s`, animationPlayState: paused || !inView ? 'paused' : 'running' }} /></i>
            {String(shots.length).padStart(2, '0')}
          </span>
        )}
        <span key={shot} className="rounded-full bg-white/85 backdrop-blur-md px-4 py-2 text-[#18201B] text-xs sm:text-sm font-semibold animate-fade-in">
          {wol(t.photoCaptions[shots[shot]!].title)}
        </span>
        {playing && (
          <>
            <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? h.play : h.pause} className={BUTTON}>
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
                {paused ? <path d="M8 5.5v13l11-6.5z" /> : <path d="M7 5.5h3.6v13H7zM13.4 5.5H17v13h-3.6z" />}
              </svg>
            </button>
            <button type="button" onClick={() => goTo(shot + 1)} aria-label={h.next} className={BUTTON}>→</button>
          </>
        )}
      </div>
    </>
  );
}

const BUTTON = 'hit-slim grid place-items-center w-9 h-9 rounded-full bg-white/85 backdrop-blur-md text-[#18201B] hover:bg-[#24603B] hover:text-white transition-colors';
