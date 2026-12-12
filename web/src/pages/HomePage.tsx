import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroBedroom from '../assets/hero-bedroom.jpg';
import heroLiving from '../assets/hero-living.jpg';
import belapurImg from '../assets/localities/cbd-belapur.jpg';
import juinagarImg from '../assets/localities/juinagar.jpg';
import khargharImg from '../assets/localities/kharghar.jpg';
import nerulImg from '../assets/localities/nerul.jpg';
import sanpadaImg from '../assets/localities/sanpada.jpg';
import seawoodsImg from '../assets/localities/seawoods.jpg';
import vashiImg from '../assets/localities/vashi.jpg';
import {
  fetchProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  type PropertyItem,
} from '../api/properties';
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

const HERO_FEATURE_SLIDES = [
  {
    id: 'verified',
    label: 'Verified Homes',
    eyebrow: '01 · Verified Flats & PGs',
    headline: 'Real room photos & video tours',
    description:
      'Owner-checked flats and PGs across Kharghar, Seawoods, Nerul, and Vashi with real walkthrough videos.',
    highlights: ['Video Tours', 'Females-Only Filter', 'Zero Spam'],
  },
  {
    id: 'costs',
    label: 'Cost Split',
    eyebrow: '02 · Per-Person Cost Split',
    headline: 'Every rupee broken down upfront',
    description:
      'Rent, security deposit, brokerage, Wi-Fi, and electricity split cleanly per roommate before you visit.',
    highlights: ['Rent Share', 'Deposit & Brokerage', 'Utility Estimates'],
  },
  {
    id: 'flatmates',
    label: 'Habit Match',
    eyebrow: '03 · Gender-Safe Flatmates',
    headline: 'Match on lifestyle, not guesswork',
    description:
      'Females-safe and habit-scored roommate discovery across sleep schedule, food habits, and cleanliness.',
    highlights: ['Gender-Safe', 'Sleep & Food', 'Compatibility Score'],
  },
  {
    id: 'ai',
    label: 'AI & Chats',
    eyebrow: '04 · AI Hunter & Squad Chat',
    headline: 'Search naturally & team up faster',
    description:
      'Describe your ideal flat in plain English, shortlist homes with your flatmate group, and message directly.',
    highlights: ['AI Flat Hunter', 'Group Shortlists', 'Direct Enquiry'],
  },
];

export function HomePage({ introReady = true }: { introReady?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();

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
  const [locality, setLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [selectedFurnishing, setSelectedFurnishing] = useState('');
  const [femalesOnly, setFemalesOnly] = useState(false);
  const [maxRent, setMaxRent] = useState('');
  const [featuredFlats, setFeaturedFlats] = useState<PropertyItem[]>([]);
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
      setActiveSlideIdx((prev) => (prev + 1) % HERO_FEATURE_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [heroPaused]);

  const stepSlide = (delta: number) => {
    setActiveSlideIdx(
      (prev) => (prev + delta + HERO_FEATURE_SLIDES.length) % HERO_FEATURE_SLIDES.length
    );
  };

  useEffect(() => {
    fetchProperties({ ordering: 'recently_confirmed' })
      .then((res) => setFeaturedFlats(res.results.slice(0, 3)))
      .catch(() => {});
  }, []);

  const ownerTarget = user?.role === 'owner' || user?.role === 'admin' ? '/owner' : '/auth';

  const handleFilterSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const params = new URLSearchParams();
    if (locality) params.set('locality', locality);
    if (selectedBhk) params.set('bhk_type', selectedBhk);
    if (selectedFurnishing) params.set('furnishing_status', selectedFurnishing);
    if (femalesOnly) params.set('preferred_gender', 'female');
    if (maxRent) params.set('max_rent', maxRent);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    const qs = params.toString();
    navigate(qs ? `/flats?${qs}` : '/flats');
  };

  const handleAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk === 'pg'
        ? 'PG'
        : selectedBhk
          ? `${selectedBhk.toUpperCase()} flat`
          : '2BHK flat',
      locality ? `in ${locality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      maxRent && Number(maxRent) < 100000
        ? `under ₹${maxRent} total`
        : 'budget ₹10000 per person',
      femalesOnly ? 'for females only' : '',
      searchQuery.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    const q = searchQuery.trim().length >= 4 ? searchQuery.trim() : fallbackPrompt;
    navigate(`/flats?ai=1&q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="bhk-landing">
      {/* 1. Editorial Feature Slider Hero + Overlapping Search Card */}
      <section className="bhk-ref-hero-wrap">
        <div
          className="bhk-ref-hero-banner"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onFocusCapture={() => setHeroPaused(true)}
          onBlurCapture={() => setHeroPaused(false)}
        >
          <div className="bhk-ref-hero-grid">
            <div className="bhk-ref-hero-copy">
              <div className="bhk-hero-feature-pill">
                <span className="bhk-hero-feature-dot" aria-hidden="true" />
                <span>Navi Mumbai · Flats, PGs &amp; Flatmates</span>
              </div>
              <h1 aria-label="Find your space. Feel your place.">
                {typedHeadline.split('\n').map((line, idx, arr) => (
                  <span key={idx}>
                    {line}
                    {idx < arr.length - 1 && <br />}
                  </span>
                ))}
                {isTyping && <span className="bhk-type-caret" aria-hidden="true" />}
              </h1>
              <p>
                Verified homes, upfront per-person cost splits, and habit-matched flatmates across
                Kharghar, Seawoods, Nerul, and Vashi.
              </p>
            </div>

            <div className="bhk-hero-slider-card" aria-roledescription="carousel" aria-label="What findmeflats offers">
              <div className="bhk-hero-slider-viewport">
                <div
                  className="bhk-hero-slider-track"
                  style={{ transform: `translateX(-${activeSlideIdx * 100}%)` }}
                >
                  {HERO_FEATURE_SLIDES.map((slide) => (
                    <div key={slide.id} className="bhk-hero-slide-panel">
                      <span className="bhk-hero-slide-eyebrow">{slide.eyebrow}</span>
                      <h2>{slide.headline}</h2>
                      <p>{slide.description}</p>
                      <div className="bhk-hero-slide-tags">
                        {slide.highlights.map((tag) => (
                          <span key={tag} className="bhk-hero-slide-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bhk-hero-slider-footer">
                <div className="bhk-hero-slide-nav" role="tablist" aria-label="Choose feature slide">
                  {HERO_FEATURE_SLIDES.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={idx === activeSlideIdx}
                      className={`bhk-hero-slide-pill ${idx === activeSlideIdx ? 'active' : ''}`}
                      onClick={() => setActiveSlideIdx(idx)}
                    >
                      {slide.label}
                    </button>
                  ))}
                </div>
                <div className="bhk-hero-slide-arrows">
                  <button
                    type="button"
                    className="bhk-hero-arrow-btn"
                    aria-label="Previous feature"
                    onClick={() => stepSlide(-1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="bhk-hero-arrow-btn"
                    aria-label="Next feature"
                    onClick={() => stepSlide(1)}
                  >
                    →
                  </button>
                </div>
              </div>
            </div>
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
                  placeholder="Try '2BHK near DY Patil Nerul under ₹18k'"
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

                <Link to="/flats" className="bhk-ref-all-link">
                  View all flats →
                </Link>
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
                  Browse Matches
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
                <strong>List your flat with zero brokerage</strong>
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

      {/* 2. Spacious Verified Homes Grid (3-up Airbnb-style clean cards) */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Verified homes in Navi Mumbai</h2>
            <p className="bhk-section-sub">
              Direct from owners, with rent and shared utilities calculated per person
            </p>
          </div>
          <Link to="/flats" className="bhk-ref-head-link">
            View all flats →
          </Link>
        </div>

        {featuredFlats.length > 0 ? (
          <div className="bhk-spacious-flats-grid">
            {featuredFlats.map((item, idx) => {
              const primaryImg = item.images.find((i) => i.is_primary) || item.images[0];
              const fallbackPhoto = idx % 2 === 0 ? heroLiving : heroBedroom;
              return (
                <Link
                  key={item.id}
                  to={`/flats/${item.id}`}
                  className="bhk-spacious-flat-card"
                >
                  <div className="bhk-spacious-flat-media">
                    <img
                      src={primaryImg ? primaryImg.image_url : fallbackPhoto}
                      alt={item.title}
                      className="bhk-spacious-flat-img"
                    />
                  </div>
                  <div className="bhk-spacious-flat-body">
                    <div className="bhk-spacious-flat-top">
                      <strong>
                        {formatBhkLabel(item.bhk_type)} in {item.locality.name}
                      </strong>
                      <span className="bhk-spacious-flat-price">
                        {formatINR(item.cost_summary.monthly_rent_share)}
                        <small>/mo</small>
                      </span>
                    </div>
                    <p className="bhk-spacious-flat-sub">
                      {formatFurnishingLabel(item.furnishing_status)} ·{' '}
                      {item.nearby_landmark || item.display_address}
                    </p>
                    <span className="bhk-spacious-flat-allin">
                      Est. {formatINR(item.cost_summary.total_estimated_monthly_per_person)}/mo
                      all-in per person
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="bhk-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ display: 'block', marginBottom: 4 }}>Browse all zero-brokerage flats</strong>
              <span style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
                Compare verified 1RK, 1BHK, 2BHK, 3BHK, and PG listings across Navi Mumbai.
              </span>
            </div>
            <Link to="/flats" className="bhk-btn-primary">
              View all flats →
            </Link>
          </div>
        )}
      </section>

      {/* 3. Spacious Horizontal Neighbourhoods Strip */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai neighbourhoods</h2>
            <p className="bhk-section-sub">Pick an area to see active listings nearby</p>
          </div>
          <Link to="/flats" className="bhk-ref-head-link">
            View map &amp; all →
          </Link>
        </div>

        <div className="bhk-spacious-locality-rail">
          {NEIGHBOURHOODS.map((loc) => (
            <Link
              key={loc.slug}
              to={`/flats?locality=${encodeURIComponent(loc.slug)}`}
              className="bhk-spacious-locality-card"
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
            </Link>
          ))}
        </div>
      </section>

      {/* 4. Open Navy Bottom Banner */}
      <section className="bhk-ref-bottom-banner">
        <div className="bhk-ref-banner-copy">
          <h2>Save a full month&apos;s brokerage, every time.</h2>
          <p>
            Every findmeflats home splits rent, deposit, Wi-Fi, electricity, and maid share per person
            before you even message the owner.
          </p>
        </div>
        <Link to="/flats" className="bhk-btn-primary bhk-ref-banner-cta">
          Explore Verified Homes →
        </Link>
      </section>
    </div>
  );
}
