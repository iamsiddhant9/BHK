import {
  CheckCircle2,
  ChevronDown,
  IndianRupee,
  PhoneCall,
  ShieldCheck,
  TrainFront,
  Users,
  Video,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import bentoFlatmates from '../assets/bento-flatmates.webp';
import bentoSeekers from '../assets/bento-seekers.webp';
import heroBedroom from '../assets/hero-bedroom.webp';
import heroLiving from '../assets/hero-living.webp';
import naviMumbaiHero from '../assets/navi-mumbai-hero-2k.webp';
import belapurImg from '../assets/localities/cbd-belapur.webp';
import juinagarImg from '../assets/localities/juinagar.webp';
import khargharImg from '../assets/localities/kharghar.webp';
import nerulImg from '../assets/localities/nerul.webp';
import sanpadaImg from '../assets/localities/sanpada.webp';
import seawoodsImg from '../assets/localities/seawoods.webp';
import vashiImg from '../assets/localities/vashi.webp';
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

const CAMPUS_AND_STATION_PICKS: Array<{
  label: string;
  sub: string;
  params: Record<string, string>;
}> = [
  {
    label: 'Bharati Vidyapeeth · Kharghar',
    sub: 'Sector 3 & Belpada rooms',
    params: { locality: 'kharghar' },
  },
  {
    label: 'D.Y. Patil & Terna · Nerul',
    sub: 'Student & shared flats',
    params: { locality: 'nerul' },
  },
  {
    label: 'Seawoods Grand Central',
    sub: 'Station & Lakefront homes',
    params: { locality: 'seawoods' },
  },
  {
    label: 'Vashi Station & Plaza',
    sub: 'Working professional stays',
    params: { locality: 'vashi' },
  },
  {
    label: 'For-Females Safe Stays',
    sub: 'Verified women-only flats',
    params: { preferred_gender: 'female' },
  },
  {
    label: 'PGs & Shared Rooms',
    sub: 'Per-bed monthly splits',
    params: { bhk_type: 'pg' },
  },
];

const LANDING_FAQS = [
  {
    q: 'Are all listings ₹0 brokerage?',
    a: 'Direct owner listings carry ₹0 brokerage. When an existing tenant shares a society flat rented via a local broker, the exact shared brokerage per person is disclosed right inside the cost card—never surprised after a visit.',
  },
  {
    q: 'How does the For-Females filter & flatmate safety work?',
    a: 'Flats marked For Females highlight clearly in bold on every card and filter instantly. In Flatmate Discovery, female seekers only match with and see verified female seekers.',
  },
  {
    q: 'Can I verify a flat before visiting or paying a token?',
    a: 'Yes. Look for the Verified badge, watch the uploaded walkthrough video inside the listing, and call or WhatsApp +91 96992 01559 directly to schedule a live visit before transferring any deposit.',
  },
  {
    q: 'How can owners or existing flatmates post a vacant bed or room?',
    a: 'Switch to List Your Flat above or open the Owner Studio after signing in as an Owner, upload photos or a quick WhatsApp video tour, and our team reviews and verifies the listing.',
  },
];

const NAVI_MUMBAI_SKYLINE_ALT = 'Navi Mumbai Palm Beach Road skyline';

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

  const [intent, setIntent] = useState<HeroIntent>('flats');
  const [locality, setLocality] = useState(searchParams.get('locality') || '');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedBhk, setSelectedBhk] = useState(searchParams.get('bhk_type') || '');
  const [selectedFurnishing, setSelectedFurnishing] = useState(
    searchParams.get('furnishing_status') || ''
  );
  const [femalesOnly, setFemalesOnly] = useState(searchParams.get('preferred_gender') === 'female');
  const [maxRent, setMaxRent] = useState(searchParams.get('max_rent') || '');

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
      {/* 1. Pure Navi Mumbai Skyline Hero + Clean Search Card */}
      <section className="bhk-ref-hero-wrap" data-ready={introReady ? '1' : '0'}>
        <div className="bhk-hero-stage">
          <img
            src={naviMumbaiHero}
            alt={NAVI_MUMBAI_SKYLINE_ALT}
            className="bhk-hero-backdrop-img"
            loading="eager"
            decoding="sync"
            fetchPriority="high"
          />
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
                <strong>Find compatible flatmates across Navi Mumbai</strong>
                <p>
                  Compare sleep schedule, cleanliness, food habits, and monthly budget with
                  verified seekers.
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
              <IndianRupee size={21} strokeWidth={2.2} />
            </div>
            <div className="bhk-promise-text">
              <span>Pricing</span>
              <strong>No hidden charges</strong>
            </div>
          </div>

          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <ShieldCheck size={21} strokeWidth={2.2} />
            </div>
            <div className="bhk-promise-text">
              <span>Trust</span>
              <strong>Verified listers</strong>
            </div>
          </div>

          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <Users size={21} strokeWidth={2.2} />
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
                <img
                  src={heroLiving}
                  alt="Sunlit verified flat"
                  className="bhk-bento-img"
                  loading="lazy"
                  decoding="async"
                />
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
                  loading="lazy"
                  decoding="async"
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
                  loading="lazy"
                  decoding="async"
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
                  loading="lazy"
                  decoding="async"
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
              className="bhk-bento-card bhk-bento-safety-banner"
              onClick={() => handleSlideCta('females-only')}
            >
              <div className="bhk-bento-safety-row">
                <div className="bhk-bento-safety-copy">
                  <strong>For Females · Quick Safety Filter</strong>
                  <span>Jump straight to verified female-preferred homes</span>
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
                  loading="lazy"
                  decoding="async"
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

      {/* 5. How Verification Works & Campus/Station Quick-Picks */}
      <section className="bhk-authentic-trust-wrap" id="how-it-works">
        <div className="bhk-authentic-header">
          <div>
            <span className="bhk-authentic-kicker">Built for real Navi Mumbai house-hunts</span>
            <h2 className="bhk-section-title">How every listing stays honest</h2>
          </div>
          <a href="tel:+919699201559" className="bhk-authentic-phone-link">
            <PhoneCall size={15} aria-hidden="true" />
            <span>Visit help: +91 96992 01559</span>
          </a>
        </div>

        <div className="bhk-how-grid">
          <article className="bhk-how-card">
            <div className="bhk-how-top">
              <span className="bhk-how-step">01</span>
              <Video size={18} className="bhk-how-icon" aria-hidden="true" />
            </div>
            <h3>Raw photos &amp; walkthrough videos</h3>
            <p>
              Listings include real room photos and owner walkthrough videos—no studio-lit stock
              renders or bait-and-switch bedrooms.
            </p>
          </article>

          <article className="bhk-how-card">
            <div className="bhk-how-top">
              <span className="bhk-how-step">02</span>
              <IndianRupee size={18} className="bhk-how-icon" aria-hidden="true" />
            </div>
            <h3>Exact per-person cost breakdown</h3>
            <p>
              Rent share, deposit per head, brokerage (if any), maintenance, and electricity setup
              are spelled out clearly upfront.
            </p>
          </article>

          <article className="bhk-how-card">
            <div className="bhk-how-top">
              <span className="bhk-how-step">03</span>
              <CheckCircle2 size={18} className="bhk-how-icon" aria-hidden="true" />
            </div>
            <h3>Manual verification &amp; gender safety</h3>
            <p>
              Admins review new listings before marking them verified, and For-Females flats &amp;
              female flatmate discovery remain strictly isolated.
            </p>
          </article>
        </div>

        <div className="bhk-commute-strip">
          <div className="bhk-commute-label">
            <TrainFront size={16} aria-hidden="true" />
            <strong>Quick campus &amp; station picks</strong>
          </div>
          <div className="bhk-commute-pills">
            {CAMPUS_AND_STATION_PICKS.map((pick) => (
              <button
                key={pick.label}
                type="button"
                className="bhk-commute-btn"
                onClick={() => {
                  setLocality(pick.params.locality || '');
                  setFemalesOnly(pick.params.preferred_gender === 'female');
                  setSelectedBhk(pick.params.bhk_type || '');
                  applyLandingFilter(pick.params, true);
                }}
              >
                <strong>{pick.label}</strong>
                <span>{pick.sub}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 6. About Us — Real Student Story */}
      <section className="bhk-home-about-card" id="about-us" aria-label="About findmeflats">
        <div className="bhk-home-about-main">
          <span className="bhk-authentic-kicker">About Us</span>
          <h2>
            Built with local understanding. Designed to make finding a home simpler, safer, and more
            transparent.
          </h2>
          <p>
            When shifting around Kharghar and Nerul campuses, finding a genuine room meant sifting
            through forwarded WhatsApp messages, unclear brokerage demands, and staged photos. We
            started <strong>findmeflats</strong> to put real walkthrough videos, upfront per-person
            cost breakdowns, and safe flatmate matching in one honest place.
          </p>
          <p>
            We&apos;re still growing week by week—verifying real flats by hand and shaping features
            directly from student and tenant feedback.
          </p>
          <div className="bhk-home-about-actions">
            <Link to="/about" className="bhk-btn-primary">
              Read About Us
            </Link>
            <Link to="/reviews" className="bhk-btn-secondary">
              Reviews &amp; Suggestions
            </Link>
          </div>
        </div>

        <aside className="bhk-home-about-facts">
          <div className="bhk-home-about-fact">
            <span>Founders</span>
            <strong>2 Navi Mumbai college students</strong>
          </div>
          <div className="bhk-home-about-fact">
            <span>What we publish</span>
            <strong>Unedited room photos, video tours &amp; honest splits</strong>
          </div>
          <div className="bhk-home-about-fact">
            <span>Reach us directly</span>
            <a href="tel:+919699201559">+91 96992 01559 · Call or WhatsApp</a>
          </div>
        </aside>
      </section>

      {/* 7. Honest FAQ */}
      <section className="bhk-faq-section" aria-label="Common questions">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Straight answers before you visit</h2>
            <p className="bhk-section-sub">How findmeflats handles verification, brokerage, and safety</p>
          </div>
        </div>
        <div className="bhk-faq-grid">
          {LANDING_FAQS.map((item) => (
            <details key={item.q} className="bhk-faq-item">
              <summary className="bhk-faq-summary">
                <span>{item.q}</span>
                <ChevronDown size={17} className="bhk-faq-chevron" aria-hidden="true" />
              </summary>
              <p className="bhk-faq-answer">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 7. Bottom CTA Banner */}
      <section className="bhk-ref-bottom-banner">
        <div className="bhk-ref-banner-copy">
          <h2>Every detail upfront before you visit.</h2>
          <p>
            Every findmeflats home splits rent, deposit, Wi-Fi, electricity, and maintenance per
            person before you even pick up the phone.
          </p>
        </div>
        <div className="bhk-ref-banner-actions">
          <Link to={ownerTarget} className="bhk-ref-banner-secondary">
            List a Vacancy
          </Link>
          <button
            type="button"
            className="bhk-btn-primary bhk-ref-banner-cta"
            onClick={scrollToFlatsSection}
          >
            Explore Verified Homes ↑
          </button>
        </div>
      </section>
    </div>
  );
}
