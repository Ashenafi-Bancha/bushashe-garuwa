import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { photoFocus, photos, picture, type PhotoKey } from '../assets/photos';
import { fmt, useI18n } from '../i18n/I18nProvider';
import { heroPhotos, useSiteMedia } from '../lib/media';
import QuickLinks, { GuestHouseSoon } from '../components/QuickLinks';
import CulturalFoodDates from '../components/CulturalFoodDates';
import UpcomingEvents from '../components/UpcomingEvents';
import { eventStart } from '../lib/eventTime';
import { scrollToHash } from '../lib/motion';
import { heroFilmSuits } from '../lib/heroVideo';
import CardGrid from '../components/CardGrid';
import { useSiteEvents } from '../lib/events';
import HomeContact from '../components/HomeContact';
import HeroFilm from '../components/HeroFilm';
import HeroName from '../components/HeroName';
import StickyBook from '../components/StickyBook';
import { useNoIndex } from '../lib/noindex';
import { deviceTier, forcedTier, rememberSlow } from '../three/device';
import DayStory from '../components/DayStory';
import Testimonials from '../components/Testimonials';
import { wol } from '../lib/wolaitaWords';

/** The 3D landscape opening, fetched only on the pages that use it */
const LandscapeHero = lazy(() => import('../three/LandscapeHero'));

const SLIDE_MS = 6000;

/* What else is on the grounds; the words are in the translations (t.home.facilities.items) */
const facilities = ['meetingHall', 'vip', 'zoo', 'orchard', 'horses', 'crocodile', 'fish', 'restaurant'] as const;
/* the photograph of each */
const facilityPhotos: Record<(typeof facilities)[number], PhotoKey> = {
  meetingHall: 'meetingHall',
  vip: 'vipDining',
  zoo: 'zoo',
  orchard: 'papaya',
  horses: 'horses',
  crocodile: 'crocodilePond',
  fish: 'fishPond',
  restaurant: 'food',
};

/* ── A figure that counts up when it comes into view: "1,800+" counts to 1800 ── */
function CountUp({ value }: { value: string }) {
  const match = value.match(/^([^\d]*)([\d,]+)(.*)$/);
  const target = match ? Number(match[2]!.replace(/,/g, '')) : 0;
  const grouped = Boolean(match?.[2]!.includes(','));
  const [shown, setShown] = useState(match ? 0 : target);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !match) return;
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      obs.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / 1400);
        setShown(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.6 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!match) return <span>{value}</span>;
  return <span ref={ref}>{match[1]}{grouped ? shown.toLocaleString('en-US') : shown}{match[3]}</span>;
}

export default function Home({ landscape = false }: { /** Open with the 3D landscape where the device can draw it */ landscape?: boolean }) {
  const { t, lang } = useI18n();
  const h = t.home;
  // devices that cannot draw the landscape smoothly keep the photographs
  const [tier, setTier] = useState(() => (landscape ? deviceTier() : 'none'));
  // with the landscape it is a page under review
  useNoIndex(landscape);
  // the built-in slides, or the ones staff added in the admin area (Page photos)
  const siteMedia = useSiteMedia();
  const heroSlides = heroPhotos('home', siteMedia, t, lang);
  // the film opens the page, unless staff chose slides of their own or it does not suit this visitor
  const [filmSuits, setFilmSuits] = useState(heroFilmSuits);
  const film = filmSuits && tier === 'none' && !siteMedia.heroes.home?.length;
  const { events: siteEvents } = useSiteEvents();
  const slideIds = heroSlides.map((slide) => slide.id).join(' ');
  const [heroIdx, setHeroIdx] = useState(0);
  const [prevIdx, setPrevIdx] = useState<number | null>(null);
  const touchX = useRef<number | null>(null);
  const goTo = (next: number) => {
    const n = (next + heroSlides.length) % heroSlides.length;
    if (n === heroIdx) return;
    setPrevIdx(heroIdx);
    setHeroIdx(n);
  };

  useEffect(() => {
    if (film) return;
    const timer = setTimeout(() => goTo(heroIdx + 1), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [heroIdx, slideIds, film]); // eslint-disable-line react-hooks/exhaustive-deps

  // a different set of slides starts again from its first photograph
  const [shownIds, setShownIds] = useState(slideIds);
  if (shownIds !== slideIds) {
    setShownIds(slideIds);
    setHeroIdx(0);
    setPrevIdx(null);
  }
  const slide = heroSlides[heroIdx] ?? heroSlides[0]!;
  const lastSlide = prevIdx === null ? undefined : heroSlides[prevIdx];

  // have every photograph ready so each slide opens without a flash
  // (after the first has had time to arrive, so they do not slow it down on a phone)
  useEffect(() => {
    if (film) return;
    const timer = setTimeout(() => {
      heroSlides.slice(1).forEach(({ src }) => {
        const img = new Image();
        const { srcSet, sizes } = picture(src);
        if (srcSet && sizes) {
          img.sizes = sizes;
          img.srcset = srcSet;
        }
        img.src = src;
      });
    }, 2500);
    return () => clearTimeout(timer);
  }, [slideIds, film]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <main>

        {/* ═════════ HERO ═════════
            Computers: the photographs are the background of the whole opening, with a
            deep green shade from the left; the name, the line and the buttons sit on the left.
            Phones and tablets: the photographs right under the header, whole, at
            their own shape, with the words below.
            The film (HeroFilm) plays there; where it does not suit the visitor, or staff
            chose their own slides, the photographs follow one another instead:
            each new photograph is uncovered from the right over the one before, as
            in a film, and keeps drawing slowly closer. The name and the words
            follow just below. Swipe on phones. */}
        {tier !== 'none' ? (
          <Suspense fallback={<div className="h-[100svh] bg-[#F2EADA]" />}>
            <LandscapeHero
              tier={tier}
              watchSpeed={forcedTier() === null}
              onTooSlow={() => {
                rememberSlow();
                setTier('none');
              }}
            />
          </Suspense>
        ) : (
        <section className="home-hero hero-on-photo relative lg:h-[66.667vw] lg:overflow-hidden" aria-label={h.hero.title}>
          <div
            className="relative mt-16 sm:mt-[72px] aspect-[3/2] overflow-hidden bg-[#F2EADA] lg:absolute lg:inset-0 lg:mt-0 lg:w-full lg:h-full lg:aspect-auto lg:bg-[#121915]"
            onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
            onTouchEnd={(e) => {
              const start = touchX.current; touchX.current = null;
              const end = e.changedTouches[0]?.clientX;
              if (film || start === null || end === undefined || Math.abs(end - start) < 50) return;
              goTo(heroIdx + (end < start ? 1 : -1));
            }}
          >
            {film ? <HeroFilm onFail={() => setFilmSuits(false)} /> : (
            <>
            {lastSlide && (
              <div key={`out-${lastSlide.id}-${slide.id}`} className="hero-slide hero-slide-out">
                <img {...picture(lastSlide.src)} alt="" className={`relative w-full h-full object-cover ${lastSlide.pos}`} />
              </div>
            )}
            <div key={`in-${slide.id}`} className={`hero-slide ${lastSlide ? 'hero-slide-in' : 'hero-slide-first'}`}>
              {/* computers: the opening has the photographs' own shape (3:2) across the whole width, so each fills it entirely */}
              <img
                {...picture(slide.src)}
                alt={slide.alt}
                fetchPriority="high"
                className={`hero-slide-img relative w-full h-full object-cover ${slide.pos}`}
              />
            </div>
            </>
            )}

            {/* computers: the photographs melt into the page behind the words, and softly at the foot */}
            <span className="hero-shade hidden lg:block absolute inset-0 z-[3]" />
            <span className="absolute inset-x-0 bottom-0 h-6 lg:h-10 bg-gradient-to-t from-[#FAF7F0] to-transparent z-[3]" />


            {/* the name of the place in the photograph, and the way to the next one */}
            {!film && (
            <div className="absolute z-[4] right-3 bottom-3 sm:right-5 sm:bottom-5 lg:right-8 lg:bottom-8 flex items-center gap-2">
              {heroSlides.length > 1 && (
                <span className="hero-count hidden lg:flex" aria-hidden="true">
                  {String(heroIdx + 1).padStart(2, '0')}
                  <i><b key={slide.id} style={{ animationDuration: `${SLIDE_MS}ms` }} /></i>
                  {String(heroSlides.length).padStart(2, '0')}
                </span>
              )}
              <span key={slide.id} className="rounded-full bg-white/85 backdrop-blur-md px-4 py-2 text-[#18201B] text-xs sm:text-sm font-semibold animate-fade-in">
                {wol(slide.title)}
              </span>
              {heroSlides.length > 1 && (
                <button
                  type="button"
                  onClick={() => goTo(heroIdx + 1)}
                  aria-label={h.hero.next}
                  className="hit-slim grid place-items-center w-9 h-9 rounded-full bg-white/85 backdrop-blur-md text-[#18201B] hover:bg-[#24603B] hover:text-white hover:border-[#24603B] transition-colors"
                >
                  →
                </button>
              )}
            </div>
            )}
          </div>

          {/* the words: below the photographs on phones, on their upper left on computers */}
          <div className="relative z-[5] max-w-screen-xl mx-auto px-5 sm:px-8 pt-6 sm:pt-10 pb-6 lg:pb-0 lg:pt-[max(88px,6.6vw)] lg:h-full lg:flex lg:items-start">
            {/* computers: the call to the next events at the top right of the opening */}
            <div className="hidden lg:block absolute top-24 right-8 z-[6] animate-fade-up delay-300">
              <HeroEventsButton events={siteEvents} />
            </div>
            <div className="lg:w-[46%]">
            {/* the name in the lettering of the main gate, raised in 3D, sized to the screen */}
            <HeroName title={h.hero.title} className="mb-6 lg:mb-[0.9vw]" />
            <div className="flex flex-col justify-between gap-6 lg:gap-[2.2vw] animate-fade-up delay-300">
              <div className="max-w-xl lg:max-w-none">
                <p className="hero-sub font-display text-2xl sm:text-3xl font-extrabold text-[#18201B] lg:text-white lg:[text-shadow:0_2px_14px_rgba(0,0,0,0.45)] leading-tight tracking-tight mb-2">{h.hero.subtitle}</p>
                <p className="hero-desc text-[#18201B]/70 lg:text-white lg:[text-shadow:0_1px_12px_rgba(0,0,0,0.5)] text-base sm:text-lg leading-relaxed">{h.hero.lead}</p>
              </div>
              {/* the call to the next events: warm orange, a live dot and the next date; it leads to the events below */}
              <div className="lg:hidden">
                <HeroEventsButton events={siteEvents} />
              </div>
              <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
                <Link to="/discover" className="btn-primary">{h.hero.explore}</Link>
                <Link to="/visit" className="btn-outline text-[#18201B]">{t.common.planVisit}</Link>
              </div>
            </div>
            </div>
          </div>
        </section>
        )}

        {/* ═════════ THE WAY DOWN: a mouse whose wheel keeps rolling ═════════ */}
        <div className="scroll-cue pt-4 sm:pt-6 lg:pt-0" aria-hidden="true">
          <span className="scroll-cue-mouse">
            <span className="scroll-cue-wheel" />
          </span>
          <span className="scroll-cue-text">{h.hero.scroll}</span>
        </div>

        {/* ═════════ THE PLACE IN NUMBERS: a card for each figure ═════════ */}
        <section className="px-5 sm:px-8 pt-6 lg:pt-8">
          <ul data-wave className="max-w-screen-xl mx-auto grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
            {h.facts.items.map((fact) => (
              <li key={fact.label} className="fact-card">
                <div className="font-display text-[1.6rem] sm:text-4xl xl:text-[2rem] font-extrabold leading-none tracking-[-0.03em] text-[#1B4A2D] whitespace-nowrap">
                  <CountUp value={fact.value} />
                </div>
                <div className="text-[13px] sm:text-sm text-[#18201B]/65 mt-2.5 leading-snug">{wol(fact.label)}</div>
              </li>
            ))}
          </ul>
        </section>

        {/* ═════════ UPCOMING EVENTS: the heading types itself; each event an advertisement with a countdown ═════════ */}
        <UpcomingEvents events={siteEvents} />

        {/* ═════════ EVERY PART OF THE SITE, in order, the Guest House (coming soon) last ═════════ */}
        <QuickLinks />

        {/* ═════════ A DAY HERE: one screen that stays while the day passes with the scroll ═════════ */}
        <DayStory />

        {/* ═════════ WHAT ELSE IS ON THE GROUNDS ═════════ */}
        <section className="pt-6 sm:pt-10 pb-12 sm:pb-16" aria-labelledby="facilities-title">
          <div className="max-w-screen-xl mx-auto px-5 sm:px-8">
            <div data-reveal className="fade-section max-w-2xl mb-8 sm:mb-12">
              <span className="eyebrow mb-5">{h.facilities.eyebrow}</span>
              <h2 id="facilities-title" className="font-display text-4xl sm:text-5xl font-extrabold text-[#18201B] leading-[1] mb-4">{wol(h.facilities.title)}</h2>
              <p className="text-[#18201B]/70 text-base sm:text-lg leading-relaxed">{wol(h.facilities.desc)}</p>
            </div>
            <CardGrid grid="md:grid-cols-2 lg:grid-cols-4">
              {facilities.map((id, i) => {
                const item = h.facilities.items[id];
                const key = facilityPhotos[id];
                const number = String(i + 1).padStart(2, '0');
                return (
                  // phones: a small photograph beside the words; tablets and computers: the photograph above them
                  <div key={id} className="h-full flex md:flex-col gap-4 md:gap-0 rounded-[1.5rem] bg-white p-2.5 md:p-2.5 elev-1 overflow-hidden">
                    <div className="img-zoom relative flex-shrink-0 self-center md:self-auto w-32 sm:w-44 md:w-full aspect-[3/2] rounded-[1.1rem] overflow-hidden">
                      <img {...picture(photos[key], '(max-width: 767px) 180px, (max-width: 1023px) 50vw, 25vw')} alt={t.photos[key]} loading="lazy" className={`w-full h-full object-cover ${photoFocus[key] ?? ''}`} />
                      <span className="absolute left-2 top-2 md:left-3 md:top-3 rounded-full bg-white/90 backdrop-blur-md px-2 py-0.5 md:px-2.5 md:py-1 text-[#9C6B17] text-[11px] md:text-xs font-bold tabular-nums">{number}</span>
                    </div>
                    <div className="min-w-0 self-center md:self-auto py-1 pr-2 md:px-3.5 md:pt-4 md:pb-3.5">
                      <h3 className="font-display text-lg md:text-xl font-bold text-[#18201B] tracking-tight mb-1 md:mb-1.5">{wol(item.title)}</h3>
                      <p className="text-[#18201B]/60 text-sm leading-relaxed">{wol(item.desc)}</p>
                    </div>
                  </div>
                );
              })}
            </CardGrid>
          </div>
        </section>

        {/* ═════════ CULTURAL FOOD EVENINGS (dates from the staff area) ═════════ */}
        <CulturalFoodDates events={siteEvents} />

        {/* ═════════ LAST OF THE PLACES: the Guest House, coming soon ═════════ */}
        <GuestHouseSoon />

        {/* ═════════ WHAT GUESTS SAY: the reviews staff published (hidden until there is one) ═════════ */}
        <Testimonials />

        {/* ═════════ CONTACT: every way to reach us, and the map ═════════ */}
        <HomeContact />
        <StickyBook />
      </main>
    </>
  );
}

/** "See the upcoming events" in the opening: scrolls to the events below, or opens the Events page when none is announced */
function HeroEventsButton({ events }: { events: ReturnType<typeof useSiteEvents>['events'] }) {
  const { t, lang } = useI18n();
  const ad = t.events.ad;
  const next = events[0];
  const inner = (
    <>
      <span className="event-live-dot" aria-hidden="true" />
      <span className="flex-1">{ad.heroCta}</span>
      {next && (
        <span className="btn-hero-event-date">
          {fmt(ad.heroNext, {
            date: eventStart(next).toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-GB', { timeZone: 'Africa/Addis_Ababa', day: 'numeric', month: 'short' }),
          })}
          <span aria-hidden="true" className="btn-explore-arrow">→</span>
        </span>
      )}
      {!next && <span aria-hidden="true" className="btn-explore-arrow pr-2">→</span>}
    </>
  );
  return next ? (
    <a
      href="#upcoming"
      onClick={(event) => {
        event.preventDefault();
        scrollToHash('#upcoming');
      }}
      className="btn-hero-event self-start"
    >
      {inner}
    </a>
  ) : (
    <Link to="/events" className="btn-hero-event self-start">{inner}</Link>
  );
}
