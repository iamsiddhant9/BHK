import {
  CheckCircle2,
  ChevronDown,
  IndianRupee,
  MapPin,
  PhoneCall,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrainFront,
  Video,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import bentoFlatmates from '../assets/bento-flatmates.webp';
import bentoSeekers from '../assets/bento-seekers.webp';
import heroBedroom from '../assets/hero-bedroom.webp';
import heroLiving from '../assets/hero-living.webp';
import belapurImg from '../assets/localities/cbd-belapur.webp';
import juinagarImg from '../assets/localities/juinagar.webp';
import khargharImg from '../assets/localities/kharghar.webp';
import nerulImg from '../assets/localities/nerul.webp';
import sanpadaImg from '../assets/localities/sanpada.webp';
import seawoodsImg from '../assets/localities/seawoods.webp';
import vashiImg from '../assets/localities/vashi.webp';
import { formatINR } from '../api/properties';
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

export function HomePage({ introReady = true }: { introReady?: boolean }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [intent, setIntent] = useState<HeroIntent>('flats');
  const [locality, setLocality] = useState(searchParams.get('locality') || '');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedBhk, setSelectedBhk] = useState(searchParams.get('bhk_type') || '');
  const [selectedFurnishing, setSelectedFurnishing] = useState(
    searchParams.get('furnishing_status') || ''
  );
  const [femalesOnly, setFemalesOnly] = useState(searchParams.get('preferred_gender') === 'female');
  const [maxRent, setMaxRent] = useState(searchParams.get('max_rent') || '');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [verifiedExpanded, setVerifiedExpanded] = useState(false);
  const [aboutExpanded, setAboutExpanded] = useState(false);

  const activeFilterCount = [selectedBhk, selectedFurnishing, maxRent].filter(Boolean).length;

  const ownerTarget = user?.role === 'owner' || user?.role === 'admin' ? '/owner' : '/auth';

  const navigateToFlats = (updates: Record<string, string>) => {
    const next = new URLSearchParams();
    Object.entries(updates).forEach(([k, v]) => {
      if (v) next.set(k, v);
    });
    const qs = next.toString();
    navigate(qs ? `/flats?${qs}` : '/flats');
  };

  const handleFilterSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    navigateToFlats({
      locality,
      bhk_type: selectedBhk,
      furnishing_status: selectedFurnishing,
      preferred_gender: femalesOnly ? 'female' : '',
      max_rent: maxRent,
      q: searchQuery.trim(),
    });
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
    navigateToFlats({ ai: '1', q });
  };

  const handleSlideCta = (action: 'scroll-flats' | 'females-only' | 'ai-sample') => {
    if (action === 'females-only') {
      setFemalesOnly(true);
      navigateToFlats({ preferred_gender: 'female' });
      return;
    }
    if (action === 'ai-sample') {
      navigateToFlats({ ai: '1', q: 'Flat in Kharghar for females' });
      return;
    }
    navigate('/flats');
  };

  return (
    <div className="bhk-landing">
      {/* 1. Aesthetic Elevated Search Stage */}
      <section className="bhk-ref-hero-wrap" data-ready={introReady ? '1' : '0'}>
        <div className="bhk-search-stage">
          <div className="bhk-search-stage-head">
            <span className="bhk-search-stage-badge">
              <span className="bhk-search-live-dot" aria-hidden="true" />
              Verified Navi Mumbai rooms &amp; flatshares
            </span>
            <h1 className="bhk-search-stage-title">
              Find your next space in <span>Navi Mumbai.</span>
            </h1>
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
                  Flats
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={intent === 'flatmates'}
                  className={`bhk-ref-tab ${intent === 'flatmates' ? 'active' : ''}`}
                  onClick={() => setIntent('flatmates')}
                >
                  Flatmates
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={intent === 'owner'}
                  className={`bhk-ref-tab ${intent === 'owner' ? 'active' : ''}`}
                  onClick={() => setIntent('owner')}
                >
                  List Flat
                </button>
              </div>
              <Link to="/flats" className="bhk-ref-all-link">
                All flats →
              </Link>
            </div>

            {intent === 'flats' && (
              <form className="bhk-ref-form" onSubmit={handleFilterSearch}>
                <div className="bhk-ref-bar">
                  <div className="bhk-ref-input-wrap">
                    <Search size={16} className="bhk-ref-search-icon" aria-hidden="true" />
                    <label htmlFor="home-search-input" className="sr-only">
                      Search locality, landmark, or describe requirements
                    </label>
                    <input
                      id="home-search-input"
                      type="text"
                      className="bhk-ref-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search Kharghar, Belapur, 1 BHK, PG..."
                    />
                  </div>

                  <div className="bhk-ref-locality-wrap">
                    <MapPin size={14} className="bhk-ref-locality-icon" aria-hidden="true" />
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
                  </div>

                  <div className="bhk-ref-actions">
                    <button
                      type="button"
                      className="bhk-ref-ai-btn"
                      onClick={handleAiSearch}
                      title="Parse natural language criteria with findmeflats AI Hunter"
                    >
                      <Sparkles size={13} aria-hidden="true" />
                      <span>AI Search</span>
                    </button>
                    <button
                      type="submit"
                      className="bhk-btn-primary bhk-ref-submit-btn"
                      aria-label="Search flats"
                    >
                      <Search size={15} aria-hidden="true" />
                      <span>Search</span>
                    </button>
                  </div>
                </div>

                <div className="bhk-ref-compact-meta">
                  <div className="bhk-ref-quick-checks">
                    <button
                      type="button"
                      aria-pressed={femalesOnly}
                      className={`bhk-ref-filter-pill ${femalesOnly ? 'active' : ''}`}
                      onClick={() => setFemalesOnly((prev) => !prev)}
                    >
                      <ShieldCheck size={13} aria-hidden="true" />
                      <span>Females only</span>
                    </button>
                    <button
                      type="button"
                      aria-expanded={showMoreFilters}
                      className={`bhk-ref-filter-pill bhk-ref-filters-toggle ${showMoreFilters ? 'active' : ''}`}
                      onClick={() => setShowMoreFilters((prev) => !prev)}
                    >
                      <SlidersHorizontal size={12} aria-hidden="true" />
                      <span>Filters</span>
                      {activeFilterCount > 0 && (
                        <span className="bhk-ref-filter-count">{activeFilterCount}</span>
                      )}
                    </button>
                  </div>

                  <div className="bhk-search-quick-jumps" aria-label="Popular searches">
                    <button
                      type="button"
                      className="bhk-search-jump-chip"
                      onClick={() => navigateToFlats({ locality: 'kharghar' })}
                    >
                      Kharghar
                    </button>
                    <button
                      type="button"
                      className="bhk-search-jump-chip"
                      onClick={() => navigateToFlats({ locality: 'cbd-belapur' })}
                    >
                      CBD Belapur
                    </button>
                    <button
                      type="button"
                      className="bhk-search-jump-chip"
                      onClick={() => navigateToFlats({ max_rent: '15000' })}
                    >
                      Under ₹15k
                    </button>
                  </div>
                </div>

                {showMoreFilters && (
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
                    </div>
                  </div>
                )}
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
              <svg viewBox="0 0 36 36" width="34" height="34" fill="none">
                <path
                  d="M6 16.5L18 7l12 9.5V29a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16.5Z"
                  fill="#0f2442"
                />
                <path
                  d="M13 18h10M13 22h6M19 18c2.2 0 3.6 1.2 3.6 3s-1.4 3-3.6 3h-2l4.8 4.5"
                  stroke="#ffffff"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="28" cy="9" r="5" fill="#e65a24" />
              </svg>
            </div>
            <div className="bhk-promise-text">
              <span>Pricing</span>
              <strong>No hidden charges</strong>
            </div>
          </div>

          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <svg viewBox="0 0 36 36" width="34" height="34" fill="none">
                <rect x="6" y="7" width="16" height="24" rx="2.5" fill="#0f2442" />
                <rect x="20" y="13" width="10" height="18" rx="2" fill="#e65a24" />
                <rect x="10" y="11" width="3" height="3" rx="0.6" fill="#ffffff" />
                <rect x="15" y="11" width="3" height="3" rx="0.6" fill="#ffffff" />
                <rect x="10" y="17" width="3" height="3" rx="0.6" fill="#ffffff" />
                <rect x="15" y="17" width="3" height="3" rx="0.6" fill="#ffffff" />
                <rect x="12" y="24" width="4" height="7" rx="0.8" fill="#ffffff" />
                <rect x="23" y="17" width="3.5" height="3" rx="0.6" fill="#ffffff" />
                <rect x="23" y="23" width="3.5" height="3" rx="0.6" fill="#ffffff" />
              </svg>
            </div>
            <div className="bhk-promise-text">
              <span>Trust</span>
              <strong>Verified listers</strong>
            </div>
          </div>

          <div className="bhk-promise-pillar">
            <div className="bhk-promise-icon" aria-hidden="true">
              <svg viewBox="0 0 36 36" width="34" height="34" fill="none">
                <circle cx="13" cy="12" r="4.5" fill="#e65a24" />
                <path d="M5.5 28c0-4.4 3.4-7.5 7.5-7.5s7.5 3.1 7.5 7.5H5.5Z" fill="#e65a24" />
                <circle cx="24" cy="13.5" r="4" fill="#0f2442" />
                <path d="M17.5 28c.4-3.7 3.2-6.3 6.8-6.3 3.7 0 6.7 2.7 6.7 6.3H17.5Z" fill="#0f2442" />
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
              onClick={() => navigate('/flats')}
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

      {/* 3. Spacious Horizontal Neighbourhoods Strip */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai neighbourhoods</h2>
            <p className="bhk-section-sub">Pick an area to browse active listings in Flats</p>
          </div>
          <Link to="/flats" className="bhk-ref-head-link">
            View all flats →
          </Link>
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
              onClick={() => navigateToFlats({ locality: loc.slug })}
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

      {/* 4. Verification Standards & Local Shortcuts — Clean Editorial Layout (Collapsible on Mobile) */}
      <section
        className="bhk-pro-section"
        id="how-it-works"
        data-expanded={verifiedExpanded ? '1' : '0'}
      >
        <div className="bhk-pro-section-head">
          <button
            type="button"
            className="bhk-pro-toggle"
            aria-expanded={verifiedExpanded}
            aria-controls="how-it-works-details"
            onClick={() => setVerifiedExpanded((prev) => !prev)}
          >
            <div className="bhk-pro-toggle-text">
              <h2 className="bhk-section-title">How every listing is verified</h2>
              <p className="bhk-section-sub">
                Reviewed manually across Kharghar, Nerul, Seawoods, and Vashi before going live.
              </p>
            </div>
            <span className="bhk-pro-toggle-pill" aria-hidden="true">
              <span>{verifiedExpanded ? 'Less info' : 'More info'}</span>
              <ChevronDown size={15} />
            </span>
          </button>

          <a href="tel:+919699201559" className="bhk-pro-contact-link bhk-pro-desktop-contact">
            <PhoneCall size={14} aria-hidden="true" />
            <span>+91 96992 01559</span>
          </a>
        </div>

        <div id="how-it-works-details" className="bhk-pro-details">
          <a href="tel:+919699201559" className="bhk-pro-contact-link bhk-pro-mobile-contact">
            <PhoneCall size={14} aria-hidden="true" />
            <span>+91 96992 01559</span>
          </a>

          <div className="bhk-pro-pillars">
            <div className="bhk-pro-pillar">
              <Video size={18} className="bhk-pro-icon" aria-hidden="true" />
              <h3>Unedited room walkthroughs</h3>
              <p>
                Real room photographs and owner video tours let you inspect layout and light before
                scheduling a visit.
              </p>
            </div>

            <div className="bhk-pro-pillar">
              <IndianRupee size={18} className="bhk-pro-icon" aria-hidden="true" />
              <h3>Transparent per-person costs</h3>
              <p>
                Monthly share, deposit per head, maintenance, and any shared brokerage are listed
                upfront with no hidden extras.
              </p>
            </div>

            <div className="bhk-pro-pillar">
              <CheckCircle2 size={18} className="bhk-pro-icon" aria-hidden="true" />
              <h3>Verified listers &amp; gender safety</h3>
              <p>
                Each listing is checked before verification, and female-preferred flats and flatmate
                matches stay strictly isolated.
              </p>
            </div>
          </div>

          <div className="bhk-pro-quick-row">
            <span className="bhk-pro-quick-label">
              <TrainFront size={14} aria-hidden="true" />
              Quick filters
            </span>
            <div className="bhk-pro-quick-links">
              {CAMPUS_AND_STATION_PICKS.map((pick) => (
                <button
                  key={pick.label}
                  type="button"
                  className="bhk-pro-quick-btn"
                  onClick={() => navigateToFlats(pick.params)}
                  title={pick.sub}
                >
                  {pick.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. About Us — Clean Editorial Split (Collapsible on Mobile) */}
      <section
        className="bhk-home-about-card"
        id="about-us"
        aria-label="About findmeflats"
        data-expanded={aboutExpanded ? '1' : '0'}
      >
        <div className="bhk-home-about-main">
          <button
            type="button"
            className="bhk-home-about-toggle"
            aria-expanded={aboutExpanded}
            aria-controls="home-about-details"
            onClick={() => setAboutExpanded((prev) => !prev)}
          >
            <div className="bhk-home-about-head-text">
              <span className="bhk-pro-eyebrow">About findmeflats</span>
              <h2>
                Built with local understanding. Designed to make finding a home simpler, safer, and
                more transparent.
              </h2>
            </div>
            <span className="bhk-home-about-arrow" aria-hidden="true">
              <ChevronDown size={17} />
            </span>
          </button>

          <div id="home-about-details" className="bhk-home-about-body">
            <p>
              Searching around Kharghar and Nerul campuses often means sorting through scattered
              WhatsApp forwards, unclear deposits, and unverified photos. Created by two Navi Mumbai
              college students, <strong>findmeflats</strong> brings real walkthrough videos, clear
              per-person cost splits, and safe flatmate matching into one reliable space.
            </p>
            <div className="bhk-home-about-actions">
              <Link to="/about" className="bhk-pro-link-primary">
                More about us →
              </Link>
              <Link to="/reviews" className="bhk-pro-link-muted">
                Reviews &amp; feedback
              </Link>
            </div>
          </div>
        </div>

        <dl className="bhk-home-about-facts">
          <div className="bhk-home-about-fact">
            <dt>Team</dt>
            <dd>2 Navi Mumbai students</dd>
          </div>
          <div className="bhk-home-about-fact">
            <dt>Coverage</dt>
            <dd>Kharghar to Vashi corridor</dd>
          </div>
          <div className="bhk-home-about-fact">
            <dt>Listing standards</dt>
            <dd>Real photos, videos &amp; cost splits</dd>
          </div>
          <div className="bhk-home-about-fact">
            <dt>Visit helpline</dt>
            <dd>
              <a href="tel:+919699201559">+91 96992 01559</a>
            </dd>
          </div>
        </dl>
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
          <Link to="/flats" className="bhk-btn-primary bhk-ref-banner-cta">
            Explore Verified Homes →
          </Link>
        </div>
      </section>
    </div>
  );
}
