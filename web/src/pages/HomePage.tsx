import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import bentoFlatmates from '../assets/bento-flatmates.jpg';
import bentoSeekers from '../assets/bento-seekers.jpg';
import heroBedroom from '../assets/hero-bedroom.jpg';
import heroLiving from '../assets/hero-living.jpg';
import naviMumbaiHero from '../assets/navi-mumbai-hero-2k.webp';
import belapurImg from '../assets/localities/cbd-belapur.jpg';
import juinagarImg from '../assets/localities/juinagar.jpg';
import khargharImg from '../assets/localities/kharghar.jpg';
import nerulImg from '../assets/localities/nerul.jpg';
import sanpadaImg from '../assets/localities/sanpada.jpg';
import seawoodsImg from '../assets/localities/seawoods.jpg';
import vashiImg from '../assets/localities/vashi.jpg';
import { formatINR } from '../api/properties';
import { FlatsExplorer } from '../components/FlatsExplorer';
import { useAuth } from '../context/AuthContext';

type HeroIntent = 'flats' | 'flatmates' | 'owner';

const NEIGHBOURHOODS = [
  { slug: 'nerul', name: 'Nerul', hint: 'Terna & D.Y. Patil', image: nerulImg },
  { slug: 'seawoods', name: 'Seawoods', hint: 'Grand Central & Lake', image: seawoodsImg },
  { slug: 'kharghar', name: 'Kharghar', hint: 'Metro & NIFT', image: khargharImg },
  { slug: 'cbd-belapur', name: 'CBD Belapur', hint: 'Station & Tech Park', image: belapurImg },
  { slug: 'vashi', name: 'Vashi', hint: 'Plaza & Harbour Line', image: vashiImg },
  { slug: 'sanpada', name: 'Sanpada', hint: 'Palm Beach Road', image: sanpadaImg },
  { slug: 'juinagar', name: 'Juinagar', hint: 'Quiet Sectors', image: juinagarImg },
];

const HERO_HEADLINE = 'Find your space.\nFeel your place.';
const HERO_TYPED_STORAGE_KEY = 'bhk_hero_typed';

const SIH_BANNER_SLIDES = [
  {
    id: 'launch',
    bgImage: naviMumbaiHero,
    kicker: 'NAVI MUMBAI HOUSING · VERIFIED LISTINGS',
    isMainHeadline: true,
    headline: HERO_HEADLINE,
    description:
      'Verified flats, PGs, and shared apartments across Kharghar, Seawoods, Nerul, and Vashi with real room videos.',
    ctaLabel: 'Browse Verified Flats ↓',
    ctaAction: 'scroll-flats' as const,
    cardTitle: 'Verified Listing Spotlight',
    cardSubtitle: 'Sector 3, Kharghar · 2 BHK',
    cardRows: [
      { label: 'Rent per person', value: '₹8,000 / mo' },
      { label: 'Roommates', value: 'For Females (2 spots)' },
      { label: 'Tour media', value: '8 Photos + Video tour' },
    ],
  },
  {
    id: 'calculator',
    bgImage: heroLiving,
    kicker: 'TRANSPARENT RENTAL CALCULATOR',
    isMainHeadline: false,
    headline: 'Know your true monthly\nand move-in cost upfront.',
    description:
      'Rent, security deposit, brokerage, Wi-Fi, and electricity split transparently per flatmate before visiting.',
    ctaLabel: 'Explore Homes With Cost Split ↓',
    ctaAction: 'scroll-flats' as const,
    cardTitle: 'Per-Person Move-In Ledger',
    cardSubtitle: 'Divided automatically by flatmates',
    cardRows: [
      { label: 'Monthly rent share', value: 'Calculated live' },
      { label: 'Deposit & brokerage', value: 'Split per person' },
      { label: 'Wi-Fi & electricity', value: 'Estimated upfront' },
    ],
  },
  {
    id: 'females',
    bgImage: bentoSeekers,
    kicker: 'GENDER-SAFE & HABIT MATCHING',
    isMainHeadline: false,
    headline: 'Females-only filter and\nhabit-scored roommates.',
    description:
      'Filter verified female-only flats in one click and match on sleep schedule, food habits, and cleanliness.',
    ctaLabel: 'Show For-Females Flats ↓',
    ctaAction: 'females-only' as const,
    cardTitle: 'Safe Roommate Matching',
    cardSubtitle: 'Built for students & professionals',
    cardRows: [
      { label: 'Gender filter', value: 'For Females filter' },
      { label: 'Lifestyle habits', value: 'Sleep, food & clean score' },
      { label: 'Squad shortlists', value: 'Group flat hunting' },
    ],
  },
  {
    id: 'ai-chat',
    bgImage: bentoFlatmates,
    kicker: 'AI FLAT HUNTER & DIRECT ENQUIRY',
    isMainHeadline: false,
    headline: 'Search in plain English.\nMessage owners directly.',
    description:
      'Ask AI Flat Hunter by college, metro, or budget and chat with verified property contacts right inside the app.',
    ctaLabel: 'Try AI Flat Hunter ↓',
    ctaAction: 'ai-sample' as const,
    cardTitle: 'Example AI Search Prompt',
    cardSubtitle: '"1 BHK near Belpada Kharghar for females"',
    cardRows: [
      { label: 'Locality & metro', value: 'Auto-detected' },
      { label: 'Budget & BHK', value: 'Ranked deterministically' },
      { label: 'Direct chat', value: 'Real-time WebSocket' },
    ],
  },
];

function scrollToFlatsSection(): void {
  const target = document.getElementById('all-flats');
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export function HomePage({ introReady = true }: { introReady?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [typedHeadline, setTypedHeadline] = useState<string>(() => {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(HERO_TYPED_STORAGE_KEY) === '1') {
        return HERO_HEADLINE;
      }
      if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        return HERO_HEADLINE;
      }
    } catch {
      // Ignore storage access errors
    }
    return '';
  });
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (!introReady) return;
    if (typedHeadline === HERO_HEADLINE) return;

    setIsTyping(true);
    let idx = 0;
    const timer = window.setInterval(() => {
      idx += 1;
      setTypedHeadline(HERO_HEADLINE.slice(0, idx));
      if (idx >= HERO_HEADLINE.length) {
        window.clearInterval(timer);
        setIsTyping(false);
        try {
          sessionStorage.setItem(HERO_TYPED_STORAGE_KEY, '1');
        } catch {
          // Ignore storage restrictions
        }
      }
    }, 38);

    return () => window.clearInterval(timer);
  }, [introReady]);

  const [intent, setIntent] = useState<HeroIntent>('flats');
  const [locality, setLocality] = useState(searchParams.get('locality') || '');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedBhk, setSelectedBhk] = useState(searchParams.get('bhk_type') || '');
  const [selectedFurnishing, setSelectedFurnishing] = useState(
    searchParams.get('furnishing_status') || ''
  );
  const [femalesOnly, setFemalesOnly] = useState(searchParams.get('preferred_gender') === 'female');
  const [maxRent, setMaxRent] = useState(searchParams.get('max_rent') || '');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  useEffect(() => {
    if (heroPaused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % SIH_BANNER_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  const stepSlide = (delta: number) => {
    setActiveSlideIdx(
      (prev) => (prev + delta + SIH_BANNER_SLIDES.length) % SIH_BANNER_SLIDES.length
    );
  };

  const ownerTarget = user?.role === 'owner' || user?.role === 'admin' ? '/owner' : '/auth';

  const applyLandingFilter = (updates: Record<string, string>, clearExisting = false) => {
    const next = clearExisting ? new URLSearchParams() : new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([k, v]) => {
      if (v) next.set(k, v);
      else next.delete(k);
    });
    next.delete('page');
    setSearchParams(next, { preventScrollReset: true });
    scrollToFlatsSection();
  };

  const handleFilterSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    applyLandingFilter(
      {
        locality,
        bhk_type: selectedBhk,
        furnishing_status: selectedFurnishing,
        preferred_gender: femalesOnly ? 'female' : '',
        max_rent: maxRent,
        q: searchQuery.trim(),
      },
      true
    );
  };

  const handleAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk === 'pg'
        ? 'PG'
        : selectedBhk
          ? `${selectedBhk.toUpperCase()} flat`
          : '2BHK flat',
      locality ? `in ${locality.replace('-', ' ')}` : 'in Nerul or Kharghar',
      maxRent && Number(maxRent) < 100000
        ? `under ₹${maxRent} total`
        : 'budget ₹10000 per person',
      femalesOnly ? 'for females only' : '',
      searchQuery.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    const q = searchQuery.trim().length >= 4 ? searchQuery.trim() : fallbackPrompt;
    applyLandingFilter({ ai: '1', q }, true);
  };

  const handleSlideCta = (action: 'scroll-flats' | 'females-only' | 'ai-sample') => {
    if (action === 'females-only') {
      setFemalesOnly(true);
      applyLandingFilter({ preferred_gender: 'female' }, true);
      return;
    }
    if (action === 'ai-sample') {
      applyLandingFilter({ ai: '1', q: 'Flat in Kharghar for females' }, true);
      return;
    }
    scrollToFlatsSection();
  };

  return (
    <div className="bhk-landing">
      {/* 1. SIH-Style Full-Width Banner Carousel + Clean Search Card */}
      <section className="bhk-ref-hero-wrap">
        <div
          className="bhk-sih-carousel"
          role="region"
          aria-roledescription="carousel"
          aria-label="findmeflats highlights"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onFocusCapture={() => setHeroPaused(true)}
          onBlurCapture={() => setHeroPaused(false)}
        >
          <div
            className="bhk-sih-track"
            style={{ transform: `translateX(-${activeSlideIdx * 100}%)` }}
          >
            {SIH_BANNER_SLIDES.map((slide, idx) => {
              const isActive = idx === activeSlideIdx;
              const headlineText = slide.isMainHeadline ? typedHeadline : slide.headline;
              return (
                <article
                  key={slide.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Slide ${idx + 1} of ${SIH_BANNER_SLIDES.length}`}
                  className={`bhk-sih-slide ${isActive ? 'is-active' : ''}`}
                >
                  <img
                    src={slide.bgImage}
                    alt=""
                    aria-hidden="true"
                    className="bhk-sih-bg-img"
                  />
                  <div className="bhk-sih-scrim" />
                  <div className="bhk-sih-slide-inner">
                    <div className="bhk-sih-copy">
                      <span className="bhk-sih-kicker">{slide.kicker}</span>
                      <h1 className="bhk-sih-title">
                        {headlineText.split('\n').map((line, lIdx, arr) => (
                          <span key={lIdx}>
                            {line}
                            {lIdx < arr.length - 1 && <br />}
                          </span>
                        ))}
                        {slide.isMainHeadline && isTyping && (
                          <span className="bhk-type-caret" aria-hidden="true" />
                        )}
                      </h1>
                      <p className="bhk-sih-desc">{slide.description}</p>
                      <div className="bhk-sih-cta-row">
                        <button
                          type="button"
                          className="bhk-sih-cta-btn"
                          onClick={() => handleSlideCta(slide.ctaAction)}
                        >
                          {slide.ctaLabel}
                        </button>
                        <Link to="/matches" className="bhk-sih-ghost-btn">
                          Find Flatmates →
                        </Link>
                      </div>
                    </div>

                    <div className="bhk-sih-board">
                      <div className="bhk-sih-board-head">
                        <strong>{slide.cardTitle}</strong>
                        <span>{slide.cardSubtitle}</span>
                      </div>
                      <div className="bhk-sih-board-rows">
                        {slide.cardRows.map((row) => (
                          <div key={row.label} className="bhk-sih-board-row">
                            <span>{row.label}</span>
                            <strong>{row.value}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <button
            type="button"
            className="bhk-sih-arrow bhk-sih-arrow-left"
            aria-label="Previous slide"
            onClick={() => stepSlide(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="bhk-sih-arrow bhk-sih-arrow-right"
            aria-label="Next slide"
            onClick={() => stepSlide(1)}
          >
            ›
          </button>

          <div className="bhk-sih-dots" role="tablist" aria-label="Choose banner slide">
            {SIH_BANNER_SLIDES.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === activeSlideIdx}
                aria-label={`Slide ${idx + 1}: ${slide.kicker}`}
                className={`bhk-sih-dot ${idx === activeSlideIdx ? 'active' : ''}`}
                onClick={() => setActiveSlideIdx(idx)}
              />
            ))}
          </div>
        </div>

        <div className="bhk-ref-search-card">
          <div className="bhk-ref-card-top">
            <div className="bhk-ref-tabs" role="tablist" aria-label="Choose what you need">
              <button
                type="button"
                role="tab"
                aria-selected={intent === 'flats'}
                className={`bhk-ref-tab ${intent === 'flats' ? 'active' : ''}`}
                onClick={() => setIntent('flats')}
              >
                Find Flats
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={intent === 'flatmates'}
                className={`bhk-ref-tab ${intent === 'flatmates' ? 'active' : ''}`}
                onClick={() => setIntent('flatmates')}
              >
                Find Flatmates
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={intent === 'owner'}
                className={`bhk-ref-tab ${intent === 'owner' ? 'active' : ''}`}
                onClick={() => setIntent('owner')}
              >
                List Your Flat
              </button>
            </div>
            <span className="bhk-ref-hint">Natural language &amp; landmark search supported</span>
          </div>

          {intent === 'flats' && (
            <form className="bhk-ref-form" onSubmit={handleFilterSearch}>
              <div className="bhk-ref-bar">
                <label htmlFor="home-locality-select" className="sr-only">
                  Select locality
                </label>
                <select
                  id="home-locality-select"
                  className="bhk-ref-locality"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                >
                  <option value="">All Areas</option>
                  {NEIGHBOURHOODS.map((n) => (
                    <option key={n.slug} value={n.slug}>
                      {n.name}
                    </option>
                  ))}
                </select>

                <label htmlFor="home-search-input" className="sr-only">
                  Search locality, landmark, or describe requirements
                </label>
                <input
                  id="home-search-input"
                  type="text"
                  className="bhk-ref-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Try '1 BHK in Kharghar for females'"
                />

                <div className="bhk-ref-actions">
                  <button
                    type="button"
                    className="bhk-ref-ai-btn"
                    onClick={handleAiSearch}
                    title="Parse natural language criteria with findmeflats AI Hunter"
                  >
                    Ask AI
                  </button>
                  <button type="submit" className="bhk-btn-primary bhk-ref-submit-btn">
                    Search Flats
                  </button>
                </div>
              </div>

              <div className="bhk-ref-filter-row">
                <div className="bhk-ref-filter-selects">
                  <label htmlFor="home-bhk-select" className="sr-only">
                    BHK configuration
                  </label>
                  <select
                    id="home-bhk-select"
                    className="bhk-ref-filter-select"
                    value={selectedBhk}
                    onChange={(e) => setSelectedBhk(e.target.value)}
                  >
                    <option value="">Any BHK / PG</option>
                    <option value="pg">PG / Hostel</option>
                    <option value="1rk">1 RK</option>
                    <option value="1bhk">1 BHK</option>
                    <option value="2bhk">2 BHK</option>
                    <option value="3bhk">3 BHK</option>
                  </select>

                  <div className="bhk-budget-slider-group">
                    <div className="bhk-budget-slider-head">
                      <label htmlFor="home-rent-range">Budget</label>
                      <span>
                        {maxRent && Number(maxRent) < 100000
                          ? `Up to ${formatINR(Number(maxRent))}/mo`
                          : 'Any (₹2k – ₹1L)'}
                      </span>
                    </div>
                    <input
                      id="home-rent-range"
                      type="range"
                      className="bhk-budget-range"
                      min={2000}
                      max={100000}
                      step={1000}
                      value={maxRent ? Math.min(100000, Math.max(2000, Number(maxRent))) : 100000}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setMaxRent(val >= 100000 ? '' : String(val));
                      }}
                    />
                  </div>

                  <label htmlFor="home-furnishing-select" className="sr-only">
                    Furnishing status
                  </label>
                  <select
                    id="home-furnishing-select"
                    className="bhk-ref-filter-select"
                    value={selectedFurnishing}
                    onChange={(e) => setSelectedFurnishing(e.target.value)}
                  >
                    <option value="">Any Furnishing</option>
                    <option value="fully_furnished">Fully Furnished</option>
                    <option value="semi_furnished">Semi-Furnished</option>
                    <option value="unfurnished">Unfurnished</option>
                  </select>

                  <button
                    type="button"
                    aria-pressed={femalesOnly}
                    className={`bhk-ref-filter-pill ${femalesOnly ? 'active' : ''}`}
                    onClick={() => setFemalesOnly((prev) => !prev)}
                  >
                    Females only
                  </button>
                </div>

                <button
                  type="button"
                  className="bhk-ref-all-link"
                  style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
                  onClick={scrollToFlatsSection}
                >
                  Jump to all flats ↓
                </button>
              </div>
            </form>
          )}

          {intent === 'flatmates' && (
            <div className="bhk-ref-intent-body">
              <div>
                <strong>Gender-safe, habit-scored flatmate matching</strong>
                <p>
                  Compare sleep schedule, cleanliness, dietary habits, and budget across verified
                  Navi Mumbai seekers.
                </p>
              </div>
              <div className="bhk-ref-intent-ctas">
                <Link to="/matches" className="bhk-btn-primary bhk-ref-submit-btn">
                  Browse Flatmates
                </Link>
                <Link to={user ? '/profile' : '/auth'} className="bhk-ref-ai-btn">
                  {user ? 'Edit My Habits' : 'Set Habits'}
                </Link>
              </div>
            </div>
          )}

          {intent === 'owner' && (
            <div className="bhk-ref-intent-body">
              <div>
                <strong>List your flat with zero hassle</strong>
                <p>
                  Add real photos, publish exact per-person cost splits, and chat directly with
                  verified tenants.
                </p>
              </div>
              <Link to={ownerTarget} className="bhk-btn-primary bhk-ref-submit-btn">
                {user?.role === 'owner' || user?.role === 'admin'
                  ? 'Open Owner Dashboard'
                  : 'Sign In as Flat Owner'}
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 2. The FindMeFlats Promise & Aesthetic Bento Showcase */}
      <section className="bhk-promise-showcase" aria-label="What findmeflats provides">
        <div className="bhk-promise-eyebrow">
          <span>◆</span> THE FINDMEFLATS PROMISE <span>◆</span>
        </div>

        <div className="bhk-promise-pillars">
          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M6 4h12M6 9h12M6 14l7 6M6 9a5 5 0 0 1 0 10h2" />
              </svg>
            </div>
            <div className="bhk-promise-text">
              <span>Pricing</span>
              <strong>No hidden charges</strong>
            </div>
          </div>

          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M12 3l7 4v5c0 4.5-3 8.2-7 9-4-.8-7-4.5-7-9V7l7-4z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </div>
            <div className="bhk-promise-text">
              <span>Trust</span>
              <strong>Verified listers</strong>
            </div>
          </div>

          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="3.5" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a3.5 3.5 0 0 1 0 6.75" />
              </svg>
            </div>
            <div className="bhk-promise-text">
              <span>Matching</span>
              <strong>Flatmates who fit</strong>
            </div>
          </div>
        </div>

        <div className="bhk-bento-grid">
          <div className="bhk-bento-col">
            <button
              type="button"
              className="bhk-bento-card bhk-bento-card-tall"
              onClick={scrollToFlatsSection}
            >
              <div className="bhk-bento-inner">
                <img src={heroLiving} alt="Sunlit verified flat" className="bhk-bento-img" />
                <div className="bhk-bento-scrim" />
                <div className="bhk-bento-copy">
                  <strong>Flats</strong>
                  <span>Verified homes &amp; video tours</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className="bhk-bento-card bhk-bento-card-tall"
              onClick={() => handleSlideCta('ai-sample')}
            >
              <div className="bhk-bento-inner">
                <span className="bhk-bento-new-pill">NEW</span>
                <img
                  src={bentoSeekers}
                  alt="Students overlooking Navi Mumbai"
                  className="bhk-bento-img"
                />
                <div className="bhk-bento-scrim" />
                <div className="bhk-bento-copy">
                  <strong>Find seekers</strong>
                  <span>AI Hunter &amp; For-Females picks</span>
                </div>
              </div>
            </button>
          </div>

          <div className="bhk-bento-col">
            <button
              type="button"
              className="bhk-bento-card bhk-bento-card-wide"
              onClick={() => navigate('/matches')}
            >
              <div className="bhk-bento-inner">
                <img
                  src={bentoFlatmates}
                  alt="Compatible flatmates laughing on sofa"
                  className="bhk-bento-img"
                />
                <div className="bhk-bento-scrim" />
                <div className="bhk-bento-copy">
                  <strong>Flatmates</strong>
                  <span>Matched on lifestyle &amp; chats</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className="bhk-bento-card bhk-bento-card-wide"
              onClick={() => navigate(ownerTarget)}
            >
              <div className="bhk-bento-inner">
                <img
                  src={heroBedroom}
                  alt="Bright furnished room listing"
                  className="bhk-bento-img"
                />
                <div className="bhk-bento-scrim" />
                <div className="bhk-bento-copy">
                  <strong>My listings</strong>
                  <span>Your ads, views, enquiries</span>
                </div>
              </div>
            </button>

            <button
              type="button"
              className="bhk-bento-card bhk-bento-card-wide"
              style={{
                height: 80,
                padding: 0,
                display: 'flex',
                alignItems: 'center',
                background: 'linear-gradient(125deg, #0f2442 0%, #17345e 100%)',
                borderColor: '#0f2442',
              }}
              onClick={() => handleSlideCta('females-only')}
            >
              <div
                style={{
                  width: '100%',
                  padding: '0 22px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <strong style={{ fontSize: 16, color: '#ffffff' }}>
                    For Females · Quick Safety Filter
                  </strong>
                  <span style={{ fontSize: 13, color: 'rgba(255, 255, 255, 0.8)' }}>
                    Jump straight to verified female-preferred homes
                  </span>
                </div>
                <span className="bhk-tag-gender">For Females →</span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 3. All Flats Directly on Landing Page (with filters, AI, and Map View) */}
      <FlatsExplorer embedded />

      {/* 4. Spacious Horizontal Neighbourhoods Strip */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai neighbourhoods</h2>
            <p className="bhk-section-sub">Pick an area to filter active listings above</p>
          </div>
          <button
            type="button"
            className="bhk-ref-head-link"
            style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }}
            onClick={() => applyLandingFilter({}, true)}
          >
            Show all areas ↑
          </button>
        </div>

        <div className="bhk-spacious-locality-rail">
          {NEIGHBOURHOODS.map((loc) => (
            <button
              key={loc.slug}
              type="button"
              className="bhk-spacious-locality-card"
              style={{
                background: 'none',
                border: 0,
                padding: 0,
                textAlign: 'left',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
              onClick={() => {
                setLocality(loc.slug);
                applyLandingFilter({ locality: loc.slug }, true);
              }}
            >
              <div className="bhk-spacious-locality-media">
                <img
                  src={loc.image}
                  alt={`${loc.name}, Navi Mumbai`}
                  className="bhk-spacious-locality-img"
                />
              </div>
              <div className="bhk-spacious-locality-body">
                <strong>{loc.name}</strong>
                <span>{loc.hint}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Bottom CTA Banner */}
      <section className="bhk-ref-bottom-banner">
        <div className="bhk-ref-banner-copy">
          <h2>Every detail upfront before you visit.</h2>
          <p>
            Every findmeflats home splits rent, deposit, Wi-Fi, electricity, and maid share per person
            before you even message the owner.
          </p>
        </div>
        <button
          type="button"
          className="bhk-btn-primary bhk-ref-banner-cta"
          onClick={scrollToFlatsSection}
        >
          Explore Verified Homes ↑
        </button>
      </section>
    </div>
  );
}
