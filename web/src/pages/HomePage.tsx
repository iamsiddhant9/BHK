import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  formatINR,
  type PropertyItem,
} from '../api/properties';
import { useAuth } from '../context/AuthContext';

type HeroIntent = 'flats' | 'flatmates' | 'owner';

const BHK_OPTIONS = [
  { value: '1rk', label: '1 RK' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: '3bhk', label: '3 BHK' },
];

const FURNISHING_OPTIONS = [
  { value: 'fully_furnished', label: 'Fully Furnished' },
  { value: 'semi_furnished', label: 'Semi-Furnished' },
];

const NEIGHBOURHOODS = [
  { slug: 'nerul', name: 'Nerul', hint: 'Terna & D.Y. Patil', image: nerulImg },
  { slug: 'seawoods', name: 'Seawoods', hint: 'Grand Central & Lake', image: seawoodsImg },
  { slug: 'kharghar', name: 'Kharghar', hint: 'Metro & NIFT', image: khargharImg },
  { slug: 'cbd-belapur', name: 'CBD Belapur', hint: 'Station & Tech Park', image: belapurImg },
  { slug: 'vashi', name: 'Vashi', hint: 'Plaza & Harbour Line', image: vashiImg },
  { slug: 'sanpada', name: 'Sanpada', hint: 'Palm Beach Road', image: sanpadaImg },
  { slug: 'juinagar', name: 'Juinagar', hint: 'Quiet Sectors', image: juinagarImg },
];

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [intent, setIntent] = useState<HeroIntent>('flats');
  const [locality, setLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [selectedFurnishing, setSelectedFurnishing] = useState('');
  const [under25k, setUnder25k] = useState(false);
  const [featuredFlats, setFeaturedFlats] = useState<PropertyItem[]>([]);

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
    if (under25k) params.set('max_rent', '25000');
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    const qs = params.toString();
    navigate(qs ? `/flats?${qs}` : '/flats');
  };

  const handleAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk ? `${selectedBhk.toUpperCase()} flat` : '2BHK flat',
      locality ? `in ${locality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      under25k ? 'budget under ₹25000 total' : 'budget ₹10000 per person',
      searchQuery.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    const q = searchQuery.trim().length >= 4 ? searchQuery.trim() : fallbackPrompt;
    navigate(`/flats?ai=1&q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="bhk-landing">
      {/* 1. NoBroker-inspired Focused Hero Search Hub */}
      <section className="bhk-nb-hero">
        <div className="bhk-nb-hero-head">
          <div className="bhk-eyebrow bhk-nb-eyebrow">
            NAVI MUMBAI • 100% ZERO-BROKERAGE
          </div>
          <h1 className="bhk-nb-title">Find your flat or flatmate fast.</h1>
          <p className="bhk-nb-sub">
            Verified zero-brokerage homes and gender-safe, habit-matched flatmates — <em>ab baaye haath ka khel.</em>
          </p>
        </div>

        <div className="bhk-nb-search-shell">
          {/* Intent Switcher Tabs */}
          <div className="bhk-nb-tabs" role="tablist" aria-label="Choose what you need">
            <button
              type="button"
              role="tab"
              aria-selected={intent === 'flats'}
              className={`bhk-nb-tab ${intent === 'flats' ? 'active' : ''}`}
              onClick={() => setIntent('flats')}
            >
              Find Flats
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={intent === 'flatmates'}
              className={`bhk-nb-tab ${intent === 'flatmates' ? 'active' : ''}`}
              onClick={() => setIntent('flatmates')}
            >
              Find Flatmates
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={intent === 'owner'}
              className={`bhk-nb-tab ${intent === 'owner' ? 'active' : ''}`}
              onClick={() => setIntent('owner')}
            >
              List Your Flat
            </button>
          </div>

          {intent === 'flats' && (
            <form className="bhk-nb-panel" onSubmit={handleFilterSearch}>
              <div className="bhk-nb-bar">
                <div className="bhk-nb-city" aria-label="City">
                  <span className="bhk-nb-pin" aria-hidden="true">
                    ●
                  </span>
                  Navi Mumbai
                </div>

                <label htmlFor="home-locality-select" className="sr-only">
                  Select locality
                </label>
                <select
                  id="home-locality-select"
                  className="bhk-nb-locality-select"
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
                  className="bhk-nb-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search college, landmark, or describe what you need (e.g. 2BHK near Terna)..."
                />

                <div className="bhk-nb-bar-actions">
                  <button type="submit" className="bhk-btn-primary bhk-nb-search-btn">
                    Search Flats
                  </button>
                  <button
                    type="button"
                    className="bhk-btn-navy bhk-nb-ai-btn"
                    onClick={handleAiSearch}
                    title="Parse plain English criteria with BHK AI Hunter"
                  >
                    AI Search
                  </button>
                </div>
              </div>

              <div className="bhk-nb-filter-strip">
                <span className="bhk-nb-filter-label">Quick filters:</span>
                {BHK_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`bhk-chip ${selectedBhk === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSelectedBhk((prev) => (prev === opt.value ? '' : opt.value))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
                {FURNISHING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`bhk-chip ${selectedFurnishing === opt.value ? 'active' : ''}`}
                    onClick={() =>
                      setSelectedFurnishing((prev) => (prev === opt.value ? '' : opt.value))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`bhk-chip ${under25k ? 'active' : ''}`}
                  onClick={() => setUnder25k((v) => !v)}
                >
                  Flat ≤ ₹25,000
                </button>
              </div>
            </form>
          )}

          {intent === 'flatmates' && (
            <div className="bhk-nb-panel bhk-nb-intent-panel">
              <div>
                <strong>Compatible Flatmates, Zero Awkwardness</strong>
                <p>
                  Gender-safe matching scored on sleep schedule, cleanliness, dietary preference,
                  and distance to your college or tech park.
                </p>
              </div>
              <div className="bhk-nb-intent-actions">
                <Link to="/matches" className="bhk-btn-primary">
                  Browse Flatmate Matches →
                </Link>
                <Link to={user ? '/profile' : '/auth'} className="bhk-btn-navy">
                  {user ? 'Update My Habit Profile' : 'Set Habits & Match'}
                </Link>
              </div>
            </div>
          )}

          {intent === 'owner' && (
            <div className="bhk-nb-panel bhk-nb-intent-panel">
              <div>
                <strong>List Your Flat With Zero Commission</strong>
                <p>
                  Upload room photos, set transparent deposit and shared utility costs, and chat
                  directly with verified Navi Mumbai seekers.
                </p>
              </div>
              <div className="bhk-nb-intent-actions">
                <Link to={ownerTarget} className="bhk-btn-primary">
                  {user?.role === 'owner' || user?.role === 'admin'
                    ? 'Go to Owner Dashboard →'
                    : 'Sign In as Flat Owner →'}
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. NoBroker-style Quick Services / Core Shortcuts Row (BHK-specific) */}
      <section className="bhk-nb-services-grid" aria-label="BHK core actions">
        <Link to="/flats" className="bhk-nb-service-card bhk-hover-lift">
          <span className="bhk-nb-service-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
            </svg>
          </span>
          <strong>Zero-Brokerage Flats</strong>
          <span>Direct owner 1RK, 1BHK, 2BHK &amp; 3BHK homes</span>
        </Link>

        <Link to="/matches" className="bhk-nb-service-card bhk-hover-lift">
          <span className="bhk-nb-service-icon is-navy" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </span>
          <strong>Flatmate Matching</strong>
          <span>Gender-safe roommate scores &amp; habit filters</span>
        </Link>

        <button
          type="button"
          className="bhk-nb-service-card bhk-hover-lift bhk-nb-service-btn"
          onClick={handleAiSearch}
        >
          <span className="bhk-nb-service-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
              <path d="M11 8v6M8 11h6" />
            </svg>
          </span>
          <strong>AI Flat Hunter</strong>
          <span>Type your budget &amp; college in plain English</span>
        </button>

        <Link to={ownerTarget} className="bhk-nb-service-card bhk-hover-lift">
          <span className="bhk-nb-service-icon is-navy" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M12 8v8M8 12h8" />
            </svg>
          </span>
          <strong>Post Property Free</strong>
          <span>List rooms &amp; connect directly with tenants</span>
        </Link>
      </section>

      {/* 3. Zero-Brokerage Promise Strip */}
      <section className="bhk-nb-promise-banner">
        <div className="bhk-nb-promise-copy">
          <span className="bhk-nb-promise-pill">0% COMMISSION</span>
          <h2>Save a full month&apos;s brokerage &amp; see true all-in monthly costs upfront.</h2>
          <p>
            Every BHK home splits rent, deposit, Wi-Fi, electricity, and maid share per person
            before you even message the owner.
          </p>
        </div>
        <div className="bhk-nb-promise-cta">
          <Link to="/flats" className="bhk-btn-primary">
            Explore Verified Homes →
          </Link>
        </div>
      </section>

      {/* 4. Explore Navi Mumbai Neighbourhoods */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai Neighbourhoods</h2>
            <p className="bhk-section-sub">Tap a node to jump straight to active verified flats</p>
          </div>
          <Link to="/flats" className="bhk-text-link">
            View map &amp; all →
          </Link>
        </div>

        <div className="bhk-locality-grid">
          {NEIGHBOURHOODS.map((loc) => (
            <Link
              key={loc.slug}
              to={`/flats?locality=${encodeURIComponent(loc.slug)}`}
              className="bhk-locality-card bhk-hover-lift"
            >
              <div className="bhk-locality-media">
                <img src={loc.image} alt={`${loc.name}, Navi Mumbai`} className="bhk-locality-img" />
              </div>
              <div className="bhk-locality-body">
                <strong>{loc.name}</strong>
                <span>{loc.hint}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Recently Confirmed Verified Properties */}
      {featuredFlats.length > 0 && (
        <section className="bhk-section-block">
          <div className="bhk-section-header">
            <div>
              <h2 className="bhk-section-title">Recently Confirmed Homes</h2>
              <p className="bhk-section-sub">Active listings verified within the last 14 days</p>
            </div>
            <Link to="/flats" className="bhk-text-link">
              See all flats →
            </Link>
          </div>

          <div className="bhk-featured-grid">
            {featuredFlats.map((item) => {
              const primaryImg = item.images.find((i) => i.is_primary) || item.images[0];
              return (
                <Link
                  key={item.id}
                  to={`/flats/${item.id}`}
                  className="bhk-featured-card bhk-hover-lift"
                >
                  <div className="bhk-featured-media">
                    {primaryImg ? (
                      <img src={primaryImg.image_url} alt={item.title} className="bhk-property-img" />
                    ) : (
                      <div className="bhk-property-placeholder">
                        <span>
                          {formatBhkLabel(item.bhk_type)} • {item.locality.name}
                        </span>
                      </div>
                    )}
                    {item.is_verified && <span className="bhk-verified-overlay">✓ Verified</span>}
                  </div>
                  <div className="bhk-featured-body">
                    <div className="bhk-featured-top">
                      <strong>
                        {formatBhkLabel(item.bhk_type)} • {item.locality.name}
                      </strong>
                      <span className="bhk-featured-price">
                        {formatINR(item.cost_summary.monthly_rent_share)}/person
                      </span>
                    </div>
                    <p className="bhk-featured-sub">
                      {item.nearby_landmark || item.display_address}
                    </p>
                    <div className="bhk-featured-meta">
                      <span>Est. {formatINR(item.cost_summary.total_estimated_monthly_per_person)}/mo all-in</span>
                      <span>{item.available_rooms} room(s) open</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Why BHK (Clean 3-pillar trust row) */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Built Differently for Flat Seekers &amp; Roommates</h2>
            <p className="bhk-section-sub">Zero brokers, clear monthly costs, compatible flatmates</p>
          </div>
        </div>
        <div className="bhk-pillars-grid">
          <div className="bhk-card bhk-nb-trust-card">
            <span className="bhk-nb-trust-num">01</span>
            <strong>Direct Owner Contacts</strong>
            <p>
              Chat directly inside BHK with verified flat owners and current tenants — no broker
              calls or surprise fees.
            </p>
          </div>
          <div className="bhk-card bhk-nb-trust-card">
            <span className="bhk-nb-trust-num">02</span>
            <strong>Habit &amp; Gender-Safe Matches</strong>
            <p>
              Score flatmates on cleanliness, sleep schedule, food &amp; smoking habits with
              gender-safe filtering built in.
            </p>
          </div>
          <div className="bhk-card bhk-nb-trust-card">
            <span className="bhk-nb-trust-num">03</span>
            <strong>Honest Monthly Cost Split</strong>
            <p>
              Every listing calculates rent share, deposit split, Wi-Fi, electricity, and maid
              charges per person.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
