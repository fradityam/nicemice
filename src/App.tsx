import SiteHeader from './components/home/SiteHeader';
import Hero from './components/home/Hero';
import Marquee from './components/home/Marquee';
import Intro from './components/home/Intro';
import Catalog from './components/home/Catalog';
import Process from './components/home/Process';
import Pricing from './components/home/Pricing';
import Testimonial from './components/home/Testimonial';
import Faq from './components/home/Faq';
import FinalCta from './components/home/FinalCta';
import WhatsAppFloat from './components/home/WhatsAppFloat';
import OrderNotice from './components/home/OrderNotice';
import SiteFooter from './components/home/SiteFooter';
import { useEffect } from 'react';
import './components/home/home.css';

// Arriving from another page at /#harga (the header and the static pages link there), the
// browser looks for #harga before the app has drawn it, and stays at the top. So go there
// once the page is drawn, and again when the fonts have loaded and moved things, unless the
// visitor has scrolled by then. scroll-padding-top (home.css) keeps it below the sticky header.
function useScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const target = id && document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: 'instant' });
    const landed = window.scrollY;
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled && Math.abs(window.scrollY - landed) < 2) target.scrollIntoView({ behavior: 'instant' });
    });
    return () => {
      cancelled = true;
    };
  }, []);
}

export default function App() {
  useScrollToHash();
  return (
    <div className="nm-home">
      <SiteHeader />
      <main>
        <Hero />
        <Marquee />
        <Intro />
        <Catalog />
        <Process />
        <Pricing />
        <Testimonial />
        <Faq />
        <FinalCta />
      </main>
      <WhatsAppFloat />
      <OrderNotice />
      <SiteFooter />
    </div>
  );
}
