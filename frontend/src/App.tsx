import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import BackButton from './components/BackButton';
import SeoHead from './seo/SeoHead';
import Home from './pages/Home';
import Discover from './pages/Discover';
import Heritage from './pages/Heritage';
import Experiences from './pages/Experiences';
import Events from './pages/Events';
import Stay from './pages/Stay';
import Vip from './pages/Vip';
import MeetingHall from './pages/MeetingHall';
import Dine from './pages/Dine';
import Visit from './pages/Visit';
import Contact from './pages/Contact';
import About from './pages/About';
import FamilyHistory from './pages/FamilyHistory';
import Gallery from './pages/Gallery';
import MyBooking from './pages/MyBooking';
import { I18nProvider, useI18n } from './i18n/I18nProvider';
import { VisitCounter } from './lib/visitCount';
import PageTransition from './components/PageTransition';
import { startSmoothScroll } from './lib/motion';

/** Staff area: loaded only when someone opens /admin, so visitors never download it */
const AdminApp = lazy(() => import('./admin/AdminApp'));
/** Pages under review, not linked from the site */
const Preview = lazy(() => import('./pages/Preview'));


function NotFound() {
  const { t } = useI18n();
  return (
    <main className="pt-20 min-h-screen bg-[#FAF7F0] flex items-center justify-center">
      <div className="text-center px-6">
        <div className="font-display text-8xl text-[#18201B]/20 mb-6">404</div>
        <h1 className="font-display text-3xl font-semibold text-[#18201B] mb-4">{t.notFound.title}</h1>
        <p className="text-[#18201B]/55 font-sans text-sm mb-8">{t.notFound.text}</p>
        <a href="/" className="btn-primary">
          {t.notFound.button}
        </a>
      </div>
    </main>
  );
}

function AppLayout() {
  useEffect(() => startSmoothScroll(), []);

  return (
    <div className="min-h-screen bg-[#FAF7F0]">
      {/* a thin line across the top: how far down the page you are */}
      <div id="scroll-progress" aria-hidden="true" className="fixed top-0 inset-x-0 z-[60] h-[3px] origin-left scale-x-0 bg-[#24603B]" />
      <SeoHead />
      {/* counts the visit to each page, for the staff area's Visitors */}
      <VisitCounter />
      <Navbar />
      <BackButton />
      <PageTransition>
        {(location) => (
      <Routes location={location}>
        <Route path="/" element={<Home />} />
        {/* not linked from anywhere: the home page with the 3D landscape opening, to be judged before it goes public */}
        <Route path="/preview/hero" element={<Home landscape />} />
        {(['index', 'heritage', 'map'] as const).map((view) => (
          <Route
            key={view}
            path={view === 'index' ? '/preview' : `/preview/${view}`}
            element={
              <Suspense fallback={<main className="min-h-screen" />}>
                <Preview view={view} />
              </Suspense>
            }
          />
        ))}
        <Route path="/discover" element={<Discover />} />
        <Route path="/heritage" element={<Heritage />} />
        <Route path="/heritage/*" element={<Heritage />} />
        <Route path="/experiences" element={<Experiences />} />
        <Route path="/experiences/*" element={<Experiences />} />
        <Route path="/events" element={<Events />} />
        <Route path="/stay" element={<Stay />} />
        <Route path="/vip" element={<Vip />} />
        <Route path="/meeting-hall" element={<MeetingHall />} />
        <Route path="/dine" element={<Dine />} />
        <Route path="/gallery" element={<Gallery />} />
        <Route path="/visit" element={<Visit />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/about" element={<About />} />
        <Route path="/family-history" element={<FamilyHistory />} />
        <Route path="/booking" element={<MyBooking />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
        )}
      </PageTransition>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/admin/*"
            element={
              <Suspense fallback={<div className="min-h-screen bg-[#FAF7F0]" />}>
                <AdminApp />
              </Suspense>
            }
          />
          <Route path="*" element={<AppLayout />} />
        </Routes>
      </BrowserRouter>
    </I18nProvider>
  );
}
