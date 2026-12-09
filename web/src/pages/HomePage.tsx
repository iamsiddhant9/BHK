import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroBedroom from '../assets/hero-bedroom.jpg';
import heroLiving from '../assets/hero-living.jpg';
import naviMumbaiHero from '../assets/navi-mumbai-hero.jpg';
import belapurImg from '../assets/localities/cbd-belapur.jpg';
import juinagarImg from '../assets/localities/juinagar.jpg';
import khargharImg from '../assets/localities/kharghar.jpg';
import nerulImg from '../assets/localities/nerul.jpg';
import sanpadaImg from '../assets/localities/sanpada.jpg';
import seawoodsImg from '../assets/localities/seawoods.jpg';
import vashiImg from '../assets/localities/vashi.jpg';
import { discoverFlatmates, type SeekerCard } from '../api/flatmates';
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

const PREVIEW_FLATMATES: Array<{
  id: string;
  name: string;
  subtitle: string;
  score: number;
  summary: string;
  budget: string;
}> = [
  {
    id: 'preview-1',
    name: 'Rohan Kulkarni',
    subtitle: 'SDE • Looking in Seawoods / Nerul',
    score: 94,
    summary: 'Early riser, non-smoker, prefers quiet weeknights and a shared evening cook.',
    budget: 'Budget ≤ ₹16,000',
  },
  {
    id: 'preview-2',
    name: 'Ananya Deshmukh',
    subtitle: 'NMIMS Architecture • Kharghar',
    score: 91,
    summary: 'Vegetarian, tidy common spaces, looking for a sunlit room in a 2 BHK.',
    budget: '₹13,500/mo share',
  },
];

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [intent, setIntent] = useState<HeroIntent>('flats');
  const [locality, setLocality] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBhk, setSelectedBhk] = useState('');
  const [selectedFurnishing, setSelectedFurnishing] = useState('');
  const [under20k, setUnder20k] = useState(false);
  const [featuredFlats, setFeaturedFlats] = useState<PropertyItem[]>([]);
  const [liveMatches, setLiveMatches] = useState<SeekerCard[] | null>(null);

  useEffect(() => {
    fetchProperties({ ordering: 'recently_confirmed' })
      .then((res) => setFeaturedFlats(res.results.slice(0, 2)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user && (user.role === 'seeker' || user.role === 'admin')) {
      discoverFlatmates()
        .then((res) => setLiveMatches(res.results.slice(0, 2)))
        .catch(() => setLiveMatches([]));
    } else {
      setLiveMatches(null);
    }
  }, [user]);

  const ownerTarget = user?.role === 'owner' || user?.role === 'admin' ? '/owner' : '/auth';

  const handleFilterSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const params = new URLSearchParams();
    if (locality) params.set('locality', locality);
    if (selectedBhk) params.set('bhk_type', selectedBhk);
    if (selectedFurnishing) params.set('furnishing_status', selectedFurnishing);
    if (under20k) params.set('max_rent', '20000');
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    const qs = params.toString();
    navigate(qs ? `/flats?${qs}` : '/flats');
  };

  const handleAiSearch = () => {
    const fallbackPrompt = [
      selectedBhk ? `${selectedBhk.toUpperCase()} flat` : '2BHK flat',
      locality ? `in ${locality.replace('-', ' ')}` : 'in Nerul or Seawoods',
      under20k ? 'under ₹20000 total' : 'budget ₹10000 per person',
      searchQuery.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    const q = searchQuery.trim().length >= 4 ? searchQuery.trim() : fallbackPrompt;
    navigate(`/flats?ai=1&q=${encodeURIComponent(q)}`);
  };

  const handleLandmarkChip = () => {
    navigate('/flats?locality=nerul&q=DY+Patil');
  };

  return (
    <div className="bhk-landing">
      {/* 1. Navi Mumbai Aerial Hero Banner + Overlapping Floating Search Card */}
      <section className="bhk-ref-hero-wrap">
        <div className="bhk-ref-hero-banner">
          <img
            src={naviMumbaiHero}
            alt="Palm Beach Road and NMMC Belapur skyline in Navi Mumbai"
            className="bhk-ref-hero-img"
          />
          <div className="bhk-ref-hero-scrim" />
          <div className="bhk-ref-hero-copy">
            <h1>
              Find your flat
              <br />
              or flatmate,
              <br />
              without brokerage.
            </h1>
            <p>
              Verified owner homes and habit-matched flatmates across Kharghar, Seawoods, Nerul,
              and Vashi — with true all-in monthly costs upfront.
            </p>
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
                    title="Parse natural language criteria with BHK AI Hunter"
                  >
                    Ask AI
                  </button>
                  <button type="submit" className="bhk-btn-primary bhk-ref-submit-btn">
                    Search Flats
                  </button>
                </div>
              </div>

              <div className="bhk-ref-chips">
                <span className="bhk-ref-popular-label">Popular:</span>
                <button
                  type="button"
                  className={`bhk-ref-chip ${selectedBhk === '2bhk' ? 'active' : ''}`}
                  onClick={() => setSelectedBhk((p) => (p === '2bhk' ? '' : '2bhk'))}
                >
                  2 BHK
                </button>
                <button
                  type="button"
                  className={`bhk-ref-chip ${selectedBhk === '1bhk' ? 'active' : ''}`}
                  onClick={() => setSelectedBhk((p) => (p === '1bhk' ? '' : '1bhk'))}
                >
                  1 BHK
                </button>
                <button
                  type="button"
                  className={`bhk-ref-chip ${
                    selectedFurnishing === 'fully_furnished' ? 'active' : ''
                  }`}
                  onClick={() =>
                    setSelectedFurnishing((p) =>
                      p === 'fully_furnished' ? '' : 'fully_furnished'
                    )
                  }
                >
                  Fully Furnished
                </button>
                <button
                  type="button"
                  className={`bhk-ref-chip ${under20k ? 'active' : ''}`}
                  onClick={() => setUnder20k((v) => !v)}
                >
                  Under ₹20,000
                </button>
                <button type="button" className="bhk-ref-chip" onClick={handleLandmarkChip}>
                  Near DY Patil Nerul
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

      {/* 2. Two-Column Reference Showcase: Verified Flats (left) + Habit-Matched Flatmates (right) */}
      <section className="bhk-ref-split-grid">
        {/* Left: Verified zero-brokerage flats */}
        <div className="bhk-ref-col">
          <div className="bhk-ref-col-head">
            <div>
              <h2>Verified zero-brokerage flats</h2>
              <p>Direct from owners, with rent, Wi-Fi, and maid split calculated per person.</p>
            </div>
            <Link to="/flats" className="bhk-ref-head-link">
              View all
            </Link>
          </div>

          <div className="bhk-ref-flats-pair">
            {featuredFlats.length > 0 ? (
              featuredFlats.map((item, idx) => {
                const primaryImg = item.images.find((i) => i.is_primary) || item.images[0];
                const fallbackPhoto = idx === 0 ? heroLiving : heroBedroom;
                return (
                  <Link
                    key={item.id}
                    to={`/flats/${item.id}`}
                    className="bhk-ref-flat-card bhk-hover-lift"
                  >
                    <div className="bhk-ref-flat-media">
                      <img
                        src={primaryImg ? primaryImg.image_url : fallbackPhoto}
                        alt={item.title}
                        className="bhk-ref-flat-img"
                      />
                    </div>
                    <div className="bhk-ref-flat-body">
                      <div className="bhk-ref-flat-meta">
                        <span className="bhk-ref-zero-badge">0% Brokerage</span>
                        <span className="bhk-ref-flat-loc">{item.locality.name}</span>
                      </div>
                      <strong className="bhk-ref-flat-title">
                        {formatBhkLabel(item.bhk_type)} in {item.locality.name}
                      </strong>
                      <p className="bhk-ref-flat-sub">
                        {formatFurnishingLabel(item.furnishing_status)} •{' '}
                        {item.nearby_landmark || item.display_address}
                      </p>
                      <div className="bhk-ref-flat-price-row">
                        <span className="bhk-ref-flat-price">
                          {formatINR(item.cost_summary.monthly_rent_share)}
                          <small>/mo</small>
                        </span>
                        <span className="bhk-ref-flat-allin">
                          All-in {formatINR(item.cost_summary.total_estimated_monthly_per_person)}
                          /person
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="bhk-ref-empty-card">
                <strong>Explore active Navi Mumbai flats</strong>
                <p>Compare verified 1BHK, 2BHK, and 3BHK listings with transparent monthly splits.</p>
                <Link to="/flats" className="bhk-btn-primary">
                  Browse All Flats
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right: Habit-matched flatmates */}
        <div className="bhk-ref-col">
          <div className="bhk-ref-col-head">
            <div>
              <h2>Habit-matched flatmates</h2>
              <p>Gender-safe profiles scored on sleep, food, and tidy habits.</p>
            </div>
            <Link to="/matches" className="bhk-ref-head-link">
              Matches
            </Link>
          </div>

          <div className="bhk-ref-mate-stack">
            {liveMatches !== null ? (
              liveMatches.length > 0 ? (
                liveMatches.map((mate) => (
                  <Link
                    key={mate.id}
                    to="/matches"
                    className="bhk-ref-mate-card bhk-hover-lift"
                  >
                    <div className="bhk-ref-mate-top">
                      <div className="bhk-ref-mate-person">
                        {mate.avatar_url ? (
                          <img
                            src={mate.avatar_url}
                            alt={mate.full_name}
                            className="bhk-ref-mate-avatar"
                          />
                        ) : (
                          <div className="bhk-ref-mate-initials">
                            {getInitials(mate.full_name)}
                          </div>
                        )}
                        <div>
                          <strong>{mate.full_name}</strong>
                          <span>
                            {mate.occupation || 'Verified Seeker'}
                            {mate.preferred_localities.length > 0
                              ? ` • ${mate.preferred_localities.slice(0, 2).join(', ')}`
                              : ''}
                          </span>
                        </div>
                      </div>
                      <span className="bhk-ref-match-pill">
                        {Math.round(mate.compatibility.score)}% match
                      </span>
                    </div>
                    <p className="bhk-ref-mate-bio">
                      {mate.bio ||
                        mate.compatibility.why_you_match[0] ||
                        mate.lifestyle_tags.slice(0, 3).join(' • ') ||
                        'Verified lifestyle profile ready to match.'}
                    </p>
                    <div className="bhk-ref-mate-foot">
                      <span>
                        {mate.monthly_budget_max
                          ? `Budget ≤ ${formatINR(mate.monthly_budget_max)}`
                          : 'Flexible budget'}
                      </span>
                      <span className="bhk-ref-say-hello">Say hello</span>
                    </div>
                  </Link>
                ))
              ) : (
                <div className="bhk-ref-empty-card">
                  <strong>Unlock personalized flatmate matches</strong>
                  <p>Set your sleep, cleanliness, and dietary preferences in your profile.</p>
                  <Link to="/profile" className="bhk-btn-navy bhk-ref-empty-cta">
                    Update Habits
                  </Link>
                </div>
              )
            ) : (
              PREVIEW_FLATMATES.map((mate) => (
                <Link
                  key={mate.id}
                  to="/matches"
                  className="bhk-ref-mate-card bhk-hover-lift"
                >
                  <div className="bhk-ref-mate-top">
                    <div className="bhk-ref-mate-person">
                      <div className="bhk-ref-mate-initials">{getInitials(mate.name)}</div>
                      <div>
                        <strong>{mate.name}</strong>
                        <span>{mate.subtitle}</span>
                      </div>
                    </div>
                    <span className="bhk-ref-match-pill">{mate.score}% match</span>
                  </div>
                  <p className="bhk-ref-mate-bio">{mate.summary}</p>
                  <div className="bhk-ref-mate-foot">
                    <span>{mate.budget}</span>
                    <span className="bhk-ref-say-hello">Say hello</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 3. Explore Navi Mumbai Neighbourhoods */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai Neighbourhoods</h2>
            <p className="bhk-section-sub">Pick an area to view verified flats nearby</p>
          </div>
          <Link to="/flats" className="bhk-text-link">
            View map &amp; all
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

      {/* 4. Deep Navy Bottom Value Banner */}
      <section className="bhk-ref-bottom-banner">
        <div className="bhk-ref-banner-copy">
          <h2>Save a full month&apos;s brokerage, every time.</h2>
          <p>
            Every BHK home splits rent, deposit, Wi-Fi, electricity, and maid share per person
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
