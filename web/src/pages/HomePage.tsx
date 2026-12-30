import { ArrowRight, ChevronLeft, ChevronRight, Heart, MapPin, ShieldCheck, Video } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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

const FLATMATE_HABIT_CONTROLS = [
  { id: 'early_riser', label: 'Early riser' },
  { id: 'quiet_study', label: 'Quiet study hours' },
  { id: 'tidy_space', label: 'Tidy common areas' },
  { id: 'non_smoker', label: 'Non-smoker' },
  { id: 'veg_kitchen', label: 'Veg kitchen' },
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

function getTotalFlatRent(item: PropertyItem): number {
  if (item.cost_summary?.monthly_rent_flat && item.cost_summary.monthly_rent_flat > 0) {
    return item.cost_summary.monthly_rent_flat;
  }
  if (item.rent_basis === 'per_room') {
    const divisor = Math.max(1, item.max_occupants || item.available_rooms || 1);
    return item.monthly_rent * divisor;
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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function HomePage({ introReady: _introReady = true }: { introReady?: boolean } = {}) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'flat' | 'flatmate'>('flat');
  const [searchInput, setSearchInput] = useState('');
  const [flatmateQuery, setFlatmateQuery] = useState('');

  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [loadingProperties, setLoadingProperties] = useState(true);
  const [propertiesError, setPropertiesError] = useState<string | null>(null);

  const [liveFlatmates, setLiveFlatmates] = useState<SeekerCard[]>([]);
  const [loadingFlatmates, setLoadingFlatmates] = useState(false);

  // Interactive spotlight state
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [sharePeople, setSharePeople] = useState<1 | 2 | 3>(2);
  const [selectedHabits, setSelectedHabits] = useState<string[]>(['quiet_study', 'non_smoker']);
  const [isPaused, setIsPaused] = useState(false);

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
    if (!user || user.role !== 'seeker') {
      setLiveFlatmates([]);
      setLoadingFlatmates(false);
      return;
    }
    let active = true;
    setLoadingFlatmates(true);
    discoverFlatmates()
      .then((res) => {
        if (active) {
          setLiveFlatmates(res.results);
        }
      })
      .catch(() => {
        if (active) setLiveFlatmates([]);
      })
      .finally(() => {
        if (active) setLoadingFlatmates(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const spotlightHomes = useMemo(() => {
    const withPhotos = properties.filter((p) => p.images && p.images.length > 0);
    return (withPhotos.length > 0 ? withPhotos : properties).slice(0, 4);
  }, [properties]);

  useEffect(() => {
    if (spotlightIndex >= spotlightHomes.length && spotlightHomes.length > 0) {
      setSpotlightIndex(0);
    }
  }, [spotlightHomes.length, spotlightIndex]);

  useEffect(() => {
    if (mode !== 'flat' || isPaused || spotlightHomes.length <= 1) return;
    const timer = window.setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % spotlightHomes.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isPaused, mode, spotlightHomes.length]);

  const activeSpotlight = spotlightHomes[spotlightIndex] || null;
  const featuredFlats = useMemo(() => properties.slice(0, 6), [properties]);

  const filteredRealFlatmates = useMemo(() => {
    const q = flatmateQuery.trim().toLowerCase();
    if (!q) return liveFlatmates.slice(0, 6);
    return liveFlatmates
      .filter(
        (m) =>
          m.full_name.toLowerCase().includes(q) ||
          (m.occupation || '').toLowerCase().includes(q) ||
          m.preferred_localities.some((loc) => loc.toLowerCase().includes(q)) ||
          m.lifestyle_tags.some((tag) => tag.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [flatmateQuery, liveFlatmates]);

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
    if (!user) {
      showToast('Sign in as a seeker to view compatible flatmates');
    } else if (trimmed) {
      showToast(`Filtered flatmates for "${trimmed}"`);
    }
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

  const toggleHabit = (id: string) => {
    setSelectedHabits((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const splitMonthlyCost = useMemo(() => {
    if (!activeSpotlight) return 0;
    const totalRent = getTotalFlatRent(activeSpotlight);
    return Math.round(totalRent / sharePeople);
  }, [activeSpotlight, sharePeople]);

  const splitDepositCost = useMemo(() => {
    if (!activeSpotlight) return 0;
    const rawDeposit = activeSpotlight.cost_summary?.security_deposit_flat ?? activeSpotlight.security_deposit ?? 0;
    return Math.round(rawDeposit / sharePeople);
  }, [activeSpotlight, sharePeople]);

  return (
    <div className="bhk-home-wrap">
      {toastMessage && (
        <div className="bhk-ed-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}

      {/* B. Hero Section + Interactive Real Showcase Deck */}
      <section className="bhk-ed-hero">
        <div className="bhk-ed-container bhk-ed-hero-grid">
          <div className="bhk-ed-hero-main">
            <p className="bhk-ed-eyebrow">Find your flat. Find your fit.</p>
            <h1 className="bhk-ed-hero-headline">Your next home is closer than you think.</h1>
            <p className="bhk-ed-hero-sub">
              Discover verified flats and find real people you&rsquo;ll actually enjoy living with.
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
                      : 'Filter area, college, or lifestyle'
                  }
                  aria-label="Search location or flatmate preference"
                />
              </div>
              <button type="submit" className="bhk-ed-search-cta">
                Search
              </button>
            </form>
          </div>

          {/* Interactive Live Property Deck / Flatmate Match Preview */}
          {mode === 'flat' ? (
            <div
              className="bhk-ed-spotlight"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onTouchStart={() => setIsPaused(true)}
            >
              <div className="bhk-ed-spotlight-top">
                <span className="bhk-ed-spotlight-kicker">Live Verified Homes &amp; Cost Split</span>
                {spotlightHomes.length > 1 && (
                  <div className="bhk-ed-spotlight-nav">
                    <span className="bhk-ed-spotlight-count">
                      0{spotlightIndex + 1} / 0{spotlightHomes.length}
                    </span>
                    <button
                      type="button"
                      className="bhk-ed-step-btn"
                      aria-label="Previous featured flat"
                      onClick={() =>
                        setSpotlightIndex(
                          (prev) => (prev - 1 + spotlightHomes.length) % spotlightHomes.length
                        )
                      }
                    >
                      <ChevronLeft size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="bhk-ed-step-btn"
                      aria-label="Next featured flat"
                      onClick={() =>
                        setSpotlightIndex((prev) => (prev + 1) % spotlightHomes.length)
                      }
                    >
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {loadingProperties ? (
                <div className="bhk-ed-spotlight-skeleton">
                  <div className="bhk-ed-spotlight-photo bhk-ed-skeleton-box" />
                  <div className="bhk-ed-skeleton-line wide" />
                  <div className="bhk-ed-skeleton-line short" />
                </div>
              ) : activeSpotlight ? (
                <div key={activeSpotlight.id} className="bhk-ed-spotlight-body">
                  <Link to={`/flats/${activeSpotlight.id}`} className="bhk-ed-spotlight-photo">
                    <img
                      src={
                        activeSpotlight.images?.[0]?.image_url ||
                        getFallbackPhoto(activeSpotlight.locality?.slug)
                      }
                      alt={
                        activeSpotlight.title ||
                        `${formatBhkLabel(activeSpotlight.bhk_type)} in ${activeSpotlight.locality?.name}`
                      }
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const el = e.currentTarget;
                        if (el.dataset.fallbackApplied === '1') return;
                        el.dataset.fallbackApplied = '1';
                        el.src = getFallbackPhoto(activeSpotlight.locality?.slug);
                      }}
                    />
                    <div className="bhk-ed-spotlight-photo-scrim">
                      <div className="bhk-ed-spotlight-badges">
                        {activeSpotlight.is_verified && (
                          <span className="bhk-ed-spot-badge">Verified</span>
                        )}
                        {activeSpotlight.video_url && (
                          <span className="bhk-ed-spot-badge">
                            <Video size={11} aria-hidden="true" /> Tour
                          </span>
                        )}
                        {activeSpotlight.preferred_gender === 'female' && (
                          <span className="bhk-ed-spot-badge accent">For Females</span>
                        )}
                        {activeSpotlight.preferred_gender === 'male' && (
                          <span className="bhk-ed-spot-badge accent">For Males</span>
                        )}
                      </div>
                      <p className="bhk-ed-spot-caption">
                        {activeSpotlight.display_address || activeSpotlight.locality?.name}
                      </p>
                    </div>
                    {spotlightHomes.length > 1 && (
                      <div
                        className={`bhk-ed-spot-progress ${isPaused ? 'paused' : ''}`}
                        aria-hidden="true"
                      />
                    )}
                  </Link>

                  <div className="bhk-ed-split-panel">
                    <div className="bhk-ed-split-head">
                      <span className="bhk-ed-split-label">Check monthly split</span>
                      <div className="bhk-ed-split-pills" role="group" aria-label="Split rent between">
                        {([1, 2, 3] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            className={sharePeople === cnt ? 'active' : ''}
                            onClick={() => setSharePeople(cnt)}
                          >
                            {cnt === 1 ? 'Solo' : `${cnt} people`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="bhk-ed-split-readout">
                      <div>
                        <strong key={`${activeSpotlight.id}-${sharePeople}`} className="bhk-ed-split-price">
                          {formatINR(splitMonthlyCost)}
                          <span> / person</span>
                        </strong>
                        <p className="bhk-ed-split-meta">
                          {formatBhkLabel(activeSpotlight.bhk_type)}
                          {splitDepositCost > 0
                            ? ` · Deposit ${formatINR(splitDepositCost)}/person`
                            : ' · Ask for deposit'}
                        </p>
                      </div>
                      <Link to={`/flats/${activeSpotlight.id}`} className="bhk-ed-spot-cta">
                        View flat <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bhk-ed-spotlight-empty">
                  <p>Browse all Navi Mumbai listings and compare per-person rent splits.</p>
                  <Link to="/flats" className="bhk-ed-spot-cta">
                    Open all flats <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="bhk-ed-spotlight bhk-ed-pane-enter">
              <div className="bhk-ed-spotlight-top">
                <span className="bhk-ed-spotlight-kicker">Compatibility Priorities</span>
                <span className="bhk-ed-spotlight-count">Gender-Safe</span>
              </div>
              <p className="bhk-ed-mate-panel-title">
                Pick what matters most in a flatmate before connecting.
              </p>
              <div className="bhk-ed-habit-grid">
                {FLATMATE_HABIT_CONTROLS.map((habit) => {
                  const active = selectedHabits.includes(habit.id);
                  return (
                    <button
                      key={habit.id}
                      type="button"
                      className={`bhk-ed-habit-pill ${active ? 'active' : ''}`}
                      onClick={() => toggleHabit(habit.id)}
                    >
                      {habit.label}
                    </button>
                  );
                })}
              </div>
              <div className="bhk-ed-split-readout" style={{ marginTop: 14 }}>
                <p className="bhk-ed-split-meta" style={{ margin: 0 }}>
                  {selectedHabits.length} priority filters selected · Female &amp; male feeds stay
                  strictly isolated.
                </p>
                <Link to="/matches" className="bhk-ed-spot-cta">
                  Open matches <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Mode-controlled sections */}
      {mode === 'flat' ? (
        <div key="mode-flat" className="bhk-ed-pane-enter">
          {/* C. Featured Locations (Asymmetric Editorial Grid) */}
          <section className="bhk-ed-sec">
            <div className="bhk-ed-container">
              <div className="bhk-ed-sec-header">
                <h2 className="bhk-ed-sec-title">Featured locations</h2>
                <Link to="/flats" className="bhk-ed-sec-link">
                  All flats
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
                <div className="bhk-ed-flats-grid" aria-busy="true" aria-label="Loading flats">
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
                  <p>No active verified flats right now.</p>
                  <Link to="/flats" className="bhk-ed-sec-link">
                    Open flats search &rarr;
                  </Link>
                </div>
              ) : (
                <div className="bhk-ed-flats-grid">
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
        </div>
      ) : (
        /* E. Real Flatmate Profiles View (Only shown when Flatmates toggle active) */
        <section
          key="mode-flatmate"
          id="flatmate-section"
          className="bhk-ed-sec bhk-ed-sec-white bhk-ed-pane-enter"
        >
          <div className="bhk-ed-container">
            <div className="bhk-ed-sec-header">
              <h2 className="bhk-ed-sec-title">Find your flatmate</h2>
              <Link to="/matches" className="bhk-ed-sec-link">
                Open Flatmates
              </Link>
            </div>
            <p className="bhk-ed-mate-intro">
              Connect with verified students and working professionals in Navi Mumbai based on real
              sleep schedules, cleanliness, food habits, and shared budget.
            </p>

            {user?.role === 'seeker' ? (
              loadingFlatmates ? (
                <p className="bhk-ed-mate-intro">Loading compatible seekers...</p>
              ) : filteredRealFlatmates.length > 0 ? (
                <div className="bhk-ed-mate-list">
                  {filteredRealFlatmates.map((mate) => {
                    const budgetRange =
                      mate.monthly_budget_min && mate.monthly_budget_max
                        ? `${formatINR(mate.monthly_budget_min)} – ${formatINR(mate.monthly_budget_max)}`
                        : mate.monthly_budget_max
                          ? `Up to ${formatINR(mate.monthly_budget_max)}`
                          : 'Flexible budget';
                    const areaText =
                      mate.preferred_localities.slice(0, 2).join(' & ') || 'Navi Mumbai';
                    const metaLine = mate.occupation
                      ? `${areaText} · ${mate.occupation}`
                      : areaText;
                    const tags = mate.lifestyle_tags.slice(0, 3);
                    return (
                      <Link key={mate.id} to="/matches" className="bhk-ed-mate-card">
                        {mate.avatar_url ? (
                          <img
                            src={mate.avatar_url}
                            alt={mate.full_name}
                            className="bhk-ed-mate-photo"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="bhk-ed-mate-initials" aria-hidden="true">
                            {getInitials(mate.full_name)}
                          </div>
                        )}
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
                  })}
                </div>
              ) : (
                <div className="bhk-ed-empty-box">
                  <p>
                    {flatmateQuery
                      ? `No compatible seekers matched "${flatmateQuery}" right now.`
                      : 'No new compatible flatmate profiles right now.'}
                  </p>
                  <Link to="/matches" className="bhk-ed-sec-link">
                    View your matches &amp; requests &rarr;
                  </Link>
                </div>
              )
            ) : (
              <div className="bhk-ed-mate-gate">
                <div className="bhk-ed-mate-gate-info">
                  <div className="bhk-ed-mate-gate-title">
                    <ShieldCheck size={18} aria-hidden="true" />
                    <strong>Real flatmate profiles are gender-isolated &amp; verified</strong>
                  </div>
                  <p>
                    {user
                      ? 'Only Flat Seeker accounts can view or match with flatmate profiles to keep student and women feeds private.'
                      : 'Sign in with a Flat Seeker account to browse real compatible flatmates around Kharghar, Nerul, Seawoods, and Vashi.'}
                  </p>
                </div>
                <div className="bhk-ed-mate-gate-actions">
                  {user ? (
                    <Link to="/profile" className="bhk-ed-cta-btn">
                      Go to Profile
                    </Link>
                  ) : (
                    <Link to="/auth" className="bhk-ed-cta-btn">
                      Sign in to see real flatmates
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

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
          <Link to={mode === 'flat' ? '/flats' : '/matches'} className="bhk-ed-cta-btn">
            {mode === 'flat' ? 'Explore Homes' : 'Browse Flatmates'}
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
