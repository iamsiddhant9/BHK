import { Heart, MapPin, Video } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import bentoFlatmates from '../assets/bento-flatmates.webp';
import bentoSeekers from '../assets/bento-seekers.webp';
import belapurImg from '../assets/localities/cbd-belapur.webp';
import juinagarImg from '../assets/localities/juinagar.webp';
import khargharImg from '../assets/localities/kharghar.webp';
import nerulImg from '../assets/localities/nerul.webp';
import sanpadaImg from '../assets/localities/sanpada.webp';
import seawoodsImg from '../assets/localities/seawoods.webp';
import vashiImg from '../assets/localities/vashi.webp';
import { discoverFlatmates, SeekerCard } from '../api/flatmates';
import {
  DEFAULT_CONTACT_PHONE,
  fetchProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  PropertyItem,
  toggleSavedProperty,
} from '../api/properties';
import { useAuth } from '../context/AuthContext';

interface StationStop {
  key: string;
  slug: string;
  name: string;
  landmark: string;
  price: string;
}

const HARBOUR_STATIONS: StationStop[] = [
  {
    key: 'Vashi',
    slug: 'vashi',
    name: 'Vashi',
    landmark: 'Vashi Plaza, Inorbit & Railway Hub',
    price: 'from ₹8,500/mo',
  },
  {
    key: 'Nerul',
    slug: 'nerul',
    name: 'Nerul',
    landmark: 'D.Y. Patil University & Terna College',
    price: 'from ₹6,500/mo',
  },
  {
    key: 'Seawoods',
    slug: 'seawoods',
    name: 'Seawoods',
    landmark: 'Grand Central Mall & Palm Beach Lake',
    price: 'from ₹8,000/mo',
  },
  {
    key: 'Belapur',
    slug: 'cbd-belapur',
    name: 'Belapur',
    landmark: 'CBD Business District & Sector 20',
    price: 'from ₹7,500/mo',
  },
  {
    key: 'Kharghar',
    slug: 'kharghar',
    name: 'Kharghar',
    landmark: 'Bharati Vidyapeeth, NIFT & Belpada Metro',
    price: 'from ₹3,000/mo',
  },
];

const FEATURED_LOCATIONS = [
  {
    slug: 'kharghar',
    name: 'Kharghar',
    note: 'Metro · BV & NIFT',
    image: khargharImg,
    lead: true,
  },
  {
    slug: 'nerul',
    name: 'Nerul',
    note: 'D.Y. Patil & Terna',
    image: nerulImg,
    lead: false,
  },
  {
    slug: 'seawoods',
    name: 'Seawoods',
    note: 'Lake & Grand Central',
    image: seawoodsImg,
    lead: false,
  },
];

const LOCALITY_FALLBACKS: Record<string, string> = {
  kharghar: khargharImg,
  nerul: nerulImg,
  seawoods: seawoodsImg,
  'cbd-belapur': belapurImg,
  belapur: belapurImg,
  vashi: vashiImg,
  sanpada: sanpadaImg,
  juinagar: juinagarImg,
};

interface FallbackMate {
  id: string;
  name: string;
  budget: string;
  meta: string;
  traits: string[];
  image: string;
}

const CURATED_FLATMATES: FallbackMate[] = [
  {
    id: 'curated-meera',
    name: 'Meera Nair, 22',
    budget: '₹7,500 – 10k',
    meta: 'Kharghar Sector 3 · Design student',
    traits: ['Early riser', 'Vegetarian', 'Non-smoker'],
    image: bentoSeekers,
  },
  {
    id: 'curated-rohan',
    name: 'Rohan Deshmukh, 25',
    budget: '₹9,000 – 13k',
    meta: 'Seawoods & Nerul · Product analyst',
    traits: ['Quiet evenings', 'Tidy common areas', 'Hybrid work'],
    image: bentoFlatmates,
  },
];

const WHY_POINTS = [
  {
    num: '01',
    title: 'Verified listings',
    desc: 'Every flat and roommate profile is checked for active availability and real photographs.',
  },
  {
    num: '02',
    title: 'Better flatmate discovery',
    desc: 'Compare habits, study schedules, and house rules before sharing a space.',
  },
  {
    num: '03',
    title: 'Location-focused search',
    desc: 'Built around Navi Mumbai sectors, colleges, campuses, and Harbour Line rail stops.',
  },
  {
    num: '04',
    title: 'Less time wasted finding a home',
    desc: 'Zero duplicate listings or silent brokers—talk directly with flatmates and owners.',
  },
];

function getFallbackPhoto(slug?: string): string {
  if (slug && LOCALITY_FALLBACKS[slug]) return LOCALITY_FALLBACKS[slug];
  return khargharImg;
}

function getRentShare(item: PropertyItem): number {
  if (item.cost_summary?.monthly_rent_share && item.cost_summary.monthly_rent_share > 0) {
    return item.cost_summary.monthly_rent_share;
  }
  return item.monthly_rent;
}

function getBrokerageLabel(item: PropertyItem): string {
  const amt = item.cost_summary?.brokerage_share ?? item.brokerage_amount ?? 0;
  return amt > 0 ? `${formatINR(amt)} brokerage` : 'Zero brokerage';
}

function formatMateTag(tag: string): string {
  return tag.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function HomePage({ introReady: _introReady = true }: { introReady?: boolean } = {}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'flat' | 'flatmate'>('flat');
  const [searchInput, setSearchInput] = useState('');
  const [flatmateQuery, setFlatmateQuery] = useState('');
  const [activeStationKey, setActiveStationKey] = useState('Kharghar');

  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [loadingProperties, setLoadingProperties] = useState(true);
  const [propertiesError, setPropertiesError] = useState<string | null>(null);
  const [liveFlatmates, setLiveFlatmates] = useState<SeekerCard[]>([]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingProperties(true);
    setPropertiesError(null);

    fetchProperties({ ordering: 'recently_confirmed' })
      .then((res) => {
        if (!active) return;
        const sorted = [...res.results].sort((a, b) => {
          const aHasMedia = (a.images && a.images.length > 0) || Boolean(a.video_url);
          const bHasMedia = (b.images && b.images.length > 0) || Boolean(b.video_url);
          if (aHasMedia !== bHasMedia) return aHasMedia ? -1 : 1;
          return 0;
        });
        setProperties(sorted);
      })
      .catch(() => {
        if (!active) return;
        setPropertiesError('Could not load available homes right now.');
      })
      .finally(() => {
        if (active) setLoadingProperties(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || (user.role !== 'seeker' && user.role !== 'admin')) {
      setLiveFlatmates([]);
      return;
    }
    let active = true;
    discoverFlatmates()
      .then((res) => {
        if (active && res.results.length > 0) {
          setLiveFlatmates(res.results.slice(0, 3));
        }
      })
      .catch(() => {
        if (active) setLiveFlatmates([]);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const activeStation = useMemo(
    () => HARBOUR_STATIONS.find((s) => s.key === activeStationKey) ?? HARBOUR_STATIONS[4],
    [activeStationKey]
  );

  const featuredFlats = useMemo(() => properties.slice(0, 6), [properties]);

  const displayedCuratedMates = useMemo(() => {
    const q = flatmateQuery.trim().toLowerCase();
    if (!q) return CURATED_FLATMATES;
    const filtered = CURATED_FLATMATES.filter(
      (m) =>
        m.meta.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.traits.some((t) => t.toLowerCase().includes(q))
    );
    return filtered.length > 0 ? filtered : CURATED_FLATMATES;
  }, [flatmateQuery]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (mode === 'flat') {
      navigate(trimmed ? `/flats?q=${encodeURIComponent(trimmed)}` : '/flats');
      return;
    }
    setFlatmateQuery(trimmed);
    const section = document.getElementById('flatmate-section');
    if (section) {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    showToast(trimmed ? `Showing flatmates for "${trimmed}"` : 'Browse compatible flatmates below');
  };

  const handleToggleSave = async (item: PropertyItem) => {
    if (!user) {
      showToast('Sign in to shortlist homes');
      navigate('/auth');
      return;
    }
    const previousSaved = Boolean(item.is_saved);
    setProperties((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, is_saved: !previousSaved } : entry))
    );
    try {
      const nextSaved = await toggleSavedProperty(item.id, previousSaved);
      setProperties((prev) =>
        prev.map((entry) => (entry.id === item.id ? { ...entry, is_saved: nextSaved } : entry))
      );
      showToast(nextSaved ? 'Saved to shortlist' : 'Removed from shortlist');
    } catch {
      setProperties((prev) =>
        prev.map((entry) => (entry.id === item.id ? { ...entry, is_saved: previousSaved } : entry))
      );
      showToast('Could not update shortlist right now');
    }
  };

  return (
    <div className="bhk-home-wrap">
      {toastMessage && (
        <div className="bhk-ed-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* B. Hero Section + Interactive Harbour Line Corridor */}
      <section className="bhk-ed-hero">
        <div className="bhk-ed-container bhk-ed-hero-grid">
          <div className="bhk-ed-hero-main">
            <p className="bhk-ed-eyebrow">Find your flat. Find your fit.</p>
            <h1 className="bhk-ed-hero-headline">Your next home is closer than you think.</h1>
            <p className="bhk-ed-hero-sub">
              Discover verified flats and find people you&rsquo;ll actually enjoy living with.
            </p>

            <div className="bhk-ed-mode-switch" role="tablist" aria-label="Discovery mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'flat'}
                className={`bhk-ed-mode-btn ${mode === 'flat' ? 'active' : ''}`}
                onClick={() => setMode('flat')}
              >
                Find a Flat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'flatmate'}
                className={`bhk-ed-mode-btn ${mode === 'flatmate' ? 'active' : ''}`}
                onClick={() => setMode('flatmate')}
              >
                Find a Flatmate
              </button>
            </div>

            <form className="bhk-ed-search-bar" role="search" onSubmit={handleSearchSubmit}>
              <div className="bhk-ed-search-input-wrap">
                <MapPin size={16} strokeWidth={2} aria-hidden="true" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={
                    mode === 'flat'
                      ? 'Search Kharghar, Nerul, Seawoods'
                      : 'Preferred area or college'
                  }
                  aria-label="Search location or flatmate preference"
                />
              </div>
              <button type="submit" className="bhk-ed-search-cta">
                Search
              </button>
            </form>
          </div>

          <div className="bhk-ed-corridor" aria-label="Navi Mumbai Harbour Line selector">
            <div className="bhk-ed-corridor-eyebrow">
              <span>Harbour Line Corridor</span>
              <span>Tap a stop</span>
            </div>

            <div className="bhk-ed-corridor-line-wrap">
              <div className="bhk-ed-corridor-track" aria-hidden="true" />
              <div className="bhk-ed-stations-row" role="tablist" aria-label="Harbour Line stops">
                {HARBOUR_STATIONS.map((station) => {
                  const isActive = station.key === activeStation.key;
                  return (
                    <button
                      key={station.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`bhk-ed-station-btn ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveStationKey(station.key)}
                    >
                      <span className="bhk-ed-st-dot" />
                      <span className="bhk-ed-st-code">{station.key}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bhk-ed-station-detail">
              <div>
                <p className="bhk-ed-st-name-lg">{activeStation.name}</p>
                <p className="bhk-ed-st-landmark">{activeStation.landmark}</p>
              </div>
              <div className="bhk-ed-st-right">
                <span className="bhk-ed-st-price">{activeStation.price}</span>
                <Link
                  to={`/flats?locality=${activeStation.slug}`}
                  className="bhk-ed-st-go"
                >
                  Explore stop &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* C. Featured Locations (Asymmetric Editorial Grid) */}
      <section className="bhk-ed-sec">
        <div className="bhk-ed-container">
          <div className="bhk-ed-sec-header">
            <h2 className="bhk-ed-sec-title">Featured locations</h2>
            <Link to="/map" className="bhk-ed-sec-link">
              All areas
            </Link>
          </div>

          <div className="bhk-ed-loc-grid">
            {FEATURED_LOCATIONS.map((loc) => (
              <Link
                key={loc.slug}
                to={`/flats?locality=${loc.slug}`}
                className={`bhk-ed-loc-tile ${loc.lead ? 'lead' : ''}`}
              >
                <img src={loc.image} alt={`${loc.name}, Navi Mumbai`} loading="eager" />
                <div className="bhk-ed-loc-scrim">
                  <h3 className="bhk-ed-loc-name">{loc.name}</h3>
                  <p className="bhk-ed-loc-note">{loc.note}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* D. Discover Available Flats */}
      <section className="bhk-ed-sec">
        <div className="bhk-ed-container">
          <div className="bhk-ed-sec-header">
            <h2 className="bhk-ed-sec-title">Discover available flats</h2>
            <Link to="/flats" className="bhk-ed-sec-link">
              See all
            </Link>
          </div>

          {loadingProperties ? (
            <div className="bhk-ed-flats-rail" aria-busy="true" aria-label="Loading flats">
              {[1, 2, 3].map((slot) => (
                <div key={slot} className="bhk-ed-flat-item bhk-ed-skeleton-card">
                  <div className="bhk-ed-flat-photo-wrap bhk-ed-skeleton-box" />
                  <div className="bhk-ed-skeleton-line wide" />
                  <div className="bhk-ed-skeleton-line short" />
                </div>
              ))}
            </div>
          ) : propertiesError ? (
            <div className="bhk-ed-empty-box">
              <p>{propertiesError}</p>
              <Link to="/flats" className="bhk-ed-sec-link">
                Browse all listings &rarr;
              </Link>
            </div>
          ) : featuredFlats.length === 0 ? (
            <div className="bhk-ed-empty-box">
              <p>Fresh verified flats are being updated right now.</p>
              <Link to="/flats" className="bhk-ed-sec-link">
                Open flats search &rarr;
              </Link>
            </div>
          ) : (
            <div className="bhk-ed-flats-rail">
              {featuredFlats.map((item) => {
                const fallbackPhoto = getFallbackPhoto(item.locality?.slug);
                const coverUrl = item.images?.[0]?.image_url || fallbackPhoto;
                const rentPerPerson = getRentShare(item);
                const vacantCount = item.available_rooms || 1;
                const title = item.display_address || item.locality?.name || 'Navi Mumbai';
                const genderBadge =
                  item.preferred_gender === 'female'
                    ? 'For Females'
                    : item.preferred_gender === 'male'
                      ? 'For Males'
                      : null;

                return (
                  <article
                    key={item.id}
                    className="bhk-ed-flat-item"
                    onClick={() => navigate(`/flats/${item.id}`)}
                  >
                    <div className="bhk-ed-flat-photo-wrap">
                      <img
                        src={coverUrl}
                        alt={item.title || `${formatBhkLabel(item.bhk_type)} in ${title}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const imgEl = e.currentTarget;
                          if (imgEl.dataset.fallbackApplied === '1') return;
                          imgEl.dataset.fallbackApplied = '1';
                          imgEl.src = fallbackPhoto;
                        }}
                      />

                      {item.is_verified && (
                        <span className="bhk-ed-verified-chip">Verified</span>
                      )}

                      {item.video_url && (
                        <span className="bhk-ed-video-chip">
                          <Video size={11} aria-hidden="true" />
                          Tour
                        </span>
                      )}

                      <button
                        type="button"
                        className={`bhk-ed-fav-btn ${item.is_saved ? 'saved' : ''}`}
                        aria-label={item.is_saved ? 'Remove from shortlist' : 'Save flat'}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleToggleSave(item);
                        }}
                      >
                        <Heart
                          size={15}
                          strokeWidth={1.9}
                          fill={item.is_saved ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    <div className="bhk-ed-flat-row-1">
                      <div className="bhk-ed-flat-rent">
                        {formatINR(rentPerPerson)} <span>/ month</span>
                      </div>
                      <span className="bhk-ed-flat-avail">
                        {vacantCount} {vacantCount === 1 ? 'room' : 'rooms'} vacant
                      </span>
                    </div>

                    <div className="bhk-ed-flat-loc">{title}</div>

                    <p className="bhk-ed-flat-spec">
                      {formatBhkLabel(item.bhk_type)} &middot;{' '}
                      {formatFurnishingLabel(item.furnishing_status)} &middot;{' '}
                      {getBrokerageLabel(item)}
                      {genderBadge && (
                        <>
                          {' '}
                          &middot; <strong className="bhk-ed-gender-bold">{genderBadge}</strong>
                        </>
                      )}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* E. Find Your Flatmate */}
      <section id="flatmate-section" className="bhk-ed-sec bhk-ed-sec-white">
        <div className="bhk-ed-container">
          <div className="bhk-ed-sec-header">
            <h2 className="bhk-ed-sec-title">Find your flatmate</h2>
            <Link to="/matches" className="bhk-ed-sec-link">
              Browse profiles
            </Link>
          </div>
          <p className="bhk-ed-mate-intro">
            Match with students and working professionals on habits, schedules, and budget before you
            share a home.
          </p>

          <div className="bhk-ed-mate-list">
            {liveFlatmates.length > 0
              ? liveFlatmates.map((mate) => {
                  const budgetRange =
                    mate.monthly_budget_min && mate.monthly_budget_max
                      ? `${formatINR(mate.monthly_budget_min)} – ${formatINR(mate.monthly_budget_max)}`
                      : mate.monthly_budget_max
                        ? `Up to ${formatINR(mate.monthly_budget_max)}`
                        : 'Flexible';
                  const areaText =
                    mate.preferred_localities.slice(0, 2).join(' & ') || 'Navi Mumbai';
                  const metaLine = mate.occupation
                    ? `${areaText} · ${mate.occupation}`
                    : areaText;
                  const tags = mate.lifestyle_tags.slice(0, 3);
                  return (
                    <Link key={mate.id} to="/matches" className="bhk-ed-mate-card">
                      <img
                        src={mate.avatar_url || bentoSeekers}
                        alt={mate.full_name}
                        className="bhk-ed-mate-photo"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const el = e.currentTarget;
                          if (el.dataset.fallbackApplied === '1') return;
                          el.dataset.fallbackApplied = '1';
                          el.src = bentoSeekers;
                        }}
                      />
                      <div>
                        <div className="bhk-ed-mate-top">
                          <h3 className="bhk-ed-mate-name">
                            {mate.full_name}
                            {mate.age ? `, ${mate.age}` : ''}
                          </h3>
                          <span className="bhk-ed-mate-budget">{budgetRange}</span>
                        </div>
                        <p className="bhk-ed-mate-meta">{metaLine}</p>
                        {tags.length > 0 && (
                          <div className="bhk-ed-mate-traits">
                            {tags.map((tag) => (
                              <span key={tag} className="bhk-ed-trait">
                                {formatMateTag(tag)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </Link>
                  );
                })
              : displayedCuratedMates.map((mate) => (
                  <Link key={mate.id} to="/matches" className="bhk-ed-mate-card">
                    <img src={mate.image} alt={mate.name} className="bhk-ed-mate-photo" />
                    <div>
                      <div className="bhk-ed-mate-top">
                        <h3 className="bhk-ed-mate-name">{mate.name}</h3>
                        <span className="bhk-ed-mate-budget">{mate.budget}</span>
                      </div>
                      <p className="bhk-ed-mate-meta">{mate.meta}</p>
                      <div className="bhk-ed-mate-traits">
                        {mate.traits.map((trait) => (
                          <span key={trait} className="bhk-ed-trait">
                            {trait}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                ))}
          </div>
        </div>
      </section>

      {/* F. Why FindMeFlats */}
      <section className="bhk-ed-sec">
        <div className="bhk-ed-container">
          <div className="bhk-ed-sec-header">
            <h2 className="bhk-ed-sec-title">Why FindMeFlats</h2>
          </div>

          <ol className="bhk-ed-why-list">
            {WHY_POINTS.map((point) => (
              <li key={point.num} className="bhk-ed-why-item">
                <span className="bhk-ed-why-num">{point.num}</span>
                <div>
                  <h3>{point.title}</h3>
                  <p>{point.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* G. Final CTA Band */}
      <section className="bhk-ed-final-cta">
        <div className="bhk-ed-container bhk-ed-final-cta-inner">
          <div>
            <h2>Ready to find your place?</h2>
            <p>Your next chapter starts with the right home.</p>
          </div>
          <Link to="/flats" className="bhk-ed-cta-btn">
            Explore Homes
          </Link>
        </div>
      </section>

      <div className="bhk-ed-mini-footer">
        <span>
          FindMeFlats &middot; Navi Mumbai &middot; <Link to="/about">About</Link>
        </span>
        <a href="tel:+919699201559">{DEFAULT_CONTACT_PHONE}</a>
      </div>
    </div>
  );
}
