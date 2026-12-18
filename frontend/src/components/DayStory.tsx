import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { photos, picture, type PhotoKey } from '../assets/photos';
import { useI18n } from '../i18n/I18nProvider';
import { wol } from '../lib/wolaitaWords';

/** The parts of the day, each with its photograph and the part of it to keep in view */
const SCENES = [
  { id: 'gate', photo: 'home', pos: 'center 60%' },
  { id: 'animals', photo: 'horseRiding', pos: 'center 25%' },
  { id: 'table', photo: 'food', pos: 'center 60%' },
  { id: 'shade', photo: 'eventElders', pos: 'center 70%' },
  { id: 'evening', photo: 'eventGathering', pos: 'center 45%' },
] as const satisfies readonly { id: string; photo: PhotoKey; pos: string }[];

/**
 * "A day at Bushaashe Garuwa": one screen that stays in place while the page is
 * scrolled, as the day passes from the opening of the gate to the evening. Each
 * photograph is uncovered over the one before, like a cut in a film.
 *
 * Computers: the photographs fill the screen, the words on the left. Phones:
 * the photograph whole at the top, the words below it.
 *
 * The scroll only moves `clip-path`, `transform` and `opacity` through a few
 * CSS variables. Visitors who asked their device for less motion get the same
 * scenes one under another, and so does a browser without the script.
 */
export default function DayStory() {
  const { t } = useI18n();
  const d = t.home.day;
  const section = useRef<HTMLElement>(null);
  const [moving, setMoving] = useState(false);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setMoving(true);
  }, []);

  useEffect(() => {
    const el = section.current;
    if (!moving || !el) return;
    const layers = Array.from(el.querySelectorAll<HTMLElement>('.day-photo'));
    const bars = Array.from(el.querySelectorAll<HTMLElement>('.day-bar span'));
    let frame = 0;
    const draw = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const room = box.height - window.innerHeight;
      if (box.bottom < -200 || box.top > window.innerHeight + 200 || room <= 0) return;
      // 0 at the first scene, 4 at the last; each scene rests for a while before the next one comes
      const at = Math.min(1, Math.max(0, -box.top / room)) * SCENES.length;
      layers.forEach((layer, i) => {
        // the change to a scene happens in the last third of the one before
        const arrived = i === 0 ? 1 : Math.min(1, Math.max(0, (at - (i - 0.34)) / 0.34));
        layer.style.setProperty('--arrived', String(arrived));
        layer.style.setProperty('--through', String(Math.min(1, Math.max(0, (at - i + 0.34) / 1.34))));
        layer.style.visibility = arrived > 0 && at < i + 1.01 ? 'visible' : 'hidden';
      });
      bars.forEach((bar, i) => {
        bar.style.transform = `scaleX(${Math.min(1, Math.max(0, at - i))})`;
      });
      setScene(Math.min(SCENES.length - 1, Math.floor(at + 0.17)));
    };
    const ask = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, [moving]);

  const words = (id: (typeof SCENES)[number]['id'], last: boolean) => (
    <>
      <p className="day-time">{d.scenes[id].time}</p>
      <h3 className="font-display day-title">{wol(d.scenes[id].title)}</h3>
      <p className="day-text">{wol(d.scenes[id].text)}</p>
      {last && <Link to="/visit" className="btn-primary btn-on-dark mt-6">{t.common.planVisit}</Link>}
    </>
  );

  if (!moving) {
    return (
      <section ref={section} className="px-5 sm:px-8 py-12 sm:py-16" aria-labelledby="day-title">
        <div className="max-w-screen-xl mx-auto">
          <h2 id="day-title" className="font-display text-4xl sm:text-5xl text-[#18201B] mb-8">{wol(d.title)}</h2>
          <ol className="day-still">
            {SCENES.map(({ id, photo, pos }, i) => (
              <li key={id}>
                <img {...picture(photos[photo], '(max-width: 1023px) 100vw, 50vw')} alt={t.photos[photo]} loading="lazy" style={{ objectPosition: pos }} />
                <div>{words(id, i === SCENES.length - 1)}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  return (
    <section ref={section} className="day-story" style={{ height: `${SCENES.length * 85 + 100}svh` }} aria-labelledby="day-title">
      <div className="day-stage">
        <div className="day-photos">
          {SCENES.map(({ id, photo, pos }) => (
            <div key={id} className="day-photo">
              <img {...picture(photos[photo])} alt={t.photos[photo]} loading="lazy" style={{ objectPosition: pos }} />
            </div>
          ))}
          <span className="day-shade" aria-hidden="true" />
        </div>
        <div className="day-words">
          <h2 id="day-title" className="day-label">{wol(d.title)}</h2>
          <ol className="day-scenes">
            {SCENES.map(({ id }, i) => (
              <li key={id} className={i === scene ? 'is-now' : i < scene ? 'is-past' : ''} inert={i !== scene}>
                {words(id, i === SCENES.length - 1)}
              </li>
            ))}
          </ol>
          <div className="day-bar" aria-hidden="true">
            {SCENES.map(({ id }) => <i key={id}><span /></i>)}
          </div>
        </div>
      </div>
    </section>
  );
}
