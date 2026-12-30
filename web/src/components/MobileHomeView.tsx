import { Heart, MapPin, Phone, Play, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroLiving from '../assets/hero-living.webp';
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
import { TestimonialItem } from '../data/testimonials';

export interface MobileNeighbourhood {
  slug: string;
  name: string;
  hint: string;
  image: string;
}

export interface MobileFaqItem {
  q: string;
  a: string;
}

interface MobileHomeViewProps {
  neighbourhoods: ReadonlyArray<MobileNeighbourhood>;
  faqs: ReadonlyArray<MobileFaqItem>;
  testimonials: ReadonlyArray<TestimonialItem>;
  initialQuery?: string;
}

type QuickPill = 'all' | 'females' | 'furnished' | 'budget' | 'metro';
type InfoSheetType = 'filters' | 'verify' | 'reviews' | 'faq' | 'about' | null;

const BHK_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'Any', label: 'Any' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: 'pg', label: 'PG' },
  { value: '1rk', label: '1 RK' },
  { value: '3bhk', label: '3 BHK' },
];

const QUICK_PILLS: Array<{ id: QuickPill; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'females', label: 'For Females' },
  { id: 'furnished', label: 'Furnished' },
  { id: 'budget', label: 'Under ₹7k' },
  { id: 'metro', label: 'Near Metro' },
];

function getRentPerPerson(item: PropertyItem): number {
  const share = item.cost_summary?.monthly_rent_share;
  if (typeof share === 'number' && Number.isFinite(share) && share > 0) {
    return share;
  }
  return item.monthly_rent;
}

function getCardCoverUrl(
  item: PropertyItem,
  neighbourhoods: ReadonlyArray<MobileNeighbourhood>
): string {
  const primary = item.images?.find((img) => img.is_primary)?.image_url;
  const first = item.images?.[0]?.image_url;
  if (primary) return primary;
  if (first) return first;
  const locSlug = (item.locality?.slug || '').toLowerCase();
  const locName = (item.locality?.name || '').toLowerCase();
  const localityMatch = neighbourhoods.find(
    (n) => n.slug.toLowerCase() === locSlug || n.name.toLowerCase() === locName
  );
  return localityMatch?.image || heroLiving;
}

function matchesNearMetro(item: PropertyItem): boolean {
  const blob = [
    item.title,
    item.display_address,
    item.nearby_landmark,
    item.description,
    item.locality?.name,
    item.locality?.slug,
  ]
    .join(' ')
    .toLowerCase();
  return /metro|station|railway|belpada|sector\s*3|sector\s*7|kharghar|cbd-belapur|seawoods|nerul|vashi/.test(
    blob
  );
}

export function MobileHomeView({
  neighbourhoods,
  faqs,
  testimonials,
  initialQuery = '',
}: MobileHomeViewProps) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(max-width: 820px)').matches;
  });

  const [items, setItems] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activePill, setActivePill] = useState<QuickPill>('all');
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [selectedBhk, setSelectedBhk] = useState<string>('Any');
  const [maxBudget, setMaxBudget] = useState<number>(100000);

  const [openSheet, setOpenSheet] = useState<InfoSheetType>(null);
  const [draftBhk, setDraftBhk] = useState<string>('Any');
  const [draftBudget, setDraftBudget] = useState<number>(100000);

  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 820px)');
    const onChange = () => setIsMobileViewport(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!isMobileViewport) return;
    let active = true;
    setLoading(true);
    setError('');
    fetchProperties({ ordering: 'recently_confirmed' })
      .then((res) => {
        if (!active) return;
        setItems(res.results || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load listings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isMobileViewport]);

  useEffect(() => {
    if (!toastMsg) return;
    const id = window.setTimeout(() => setToastMsg(''), 2100);
    return () => window.clearTimeout(id);
  }, [toastMsg]);

  useEffect(() => {
    if (!openSheet) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSheet(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openSheet]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedArea !== 'all') {
        const locSlug = (item.locality?.slug || '').toLowerCase();
        const locName = (item.locality?.name || '').toLowerCase();
        const addr = (item.display_address || '').toLowerCase();
        const areaSlug = selectedArea.toLowerCase();
        const areaName = areaSlug.replace('cbd-', '');
        if (locSlug !== areaSlug && !locName.includes(areaName) && !addr.includes(areaName)) {
          return false;
        }
      }

      if (activePill === 'females' && item.preferred_gender !== 'female') return false;
      if (activePill === 'furnished' && item.furnishing_status !== 'furnished') return false;
      if (activePill === 'budget' && getRentPerPerson(item) > 7000) return false;
      if (activePill === 'metro' && !matchesNearMetro(item)) return false;

      if (selectedBhk !== 'Any' && item.bhk_type !== selectedBhk) return false;
      if (getRentPerPerson(item) > maxBudget) return false;

      if (q) {
        const haystack = [
          item.title,
          item.locality?.name,
          item.locality?.slug,
          item.display_address,
          item.nearby_landmark,
          item.bhk_type,
          formatBhkLabel(item.bhk_type),
          item.description,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [items, selectedArea, activePill, selectedBhk, maxBudget, searchQuery]);

  const hasCustomFilters = selectedBhk !== 'Any' || maxBudget < 100000;

  const openFiltersSheet = () => {
    setDraftBhk(selectedBhk);
    setDraftBudget(maxBudget);
    setOpenSheet('filters');
  };

  const applyFilterSheet = () => {
    setSelectedBhk(draftBhk);
    setMaxBudget(draftBudget);
    setOpenSheet(null);
  };

  const resetFilterSheet = () => {
    setDraftBhk('Any');
    setDraftBudget(100000);
    setSelectedBhk('Any');
    setMaxBudget(100000);
    setOpenSheet(null);
  };

  const handleToggleSave = async (e: React.MouseEvent, item: PropertyItem) => {
    e.stopPropagation();
    if (!user) {
      setToastMsg('Sign in to save flats');
      navigate('/auth');
      return;
    }
    const prevSaved = Boolean(item.is_saved);
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, is_saved: !prevSaved } : row))
    );
    try {
      const saved = await toggleSavedProperty(item.id, prevSaved);
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, is_saved: saved } : row))
      );
      setToastMsg(saved ? 'Saved listing' : 'Removed from saved');
    } catch {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, is_saved: prevSaved } : row))
      );
      setToastMsg('Could not update saved flat');
    }
  };

  return (
    <div className="bhk-m-root">
      <section className="bhk-m-hero-pad" aria-label="Search flats in Navi Mumbai">
        <h1 className="bhk-m-headline">Find a flat in Navi Mumbai.</h1>
        <div className="bhk-m-search-row">
          <div className="bhk-m-search-box">
            <Search size={16} strokeWidth={2.2} className="bhk-m-search-icon" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Kharghar, 1 BHK, PG..."
              aria-label="Search flats"
            />
            {searchQuery ? (
              <button
                type="button"
                className="bhk-m-clear-btn"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className={`bhk-m-filter-btn ${hasCustomFilters ? 'has-filter' : ''}`}
            onClick={openFiltersSheet}
            aria-label="Filters"
          >
            <SlidersHorizontal size={18} strokeWidth={2} aria-hidden="true" />
            <span className="bhk-m-filter-dot" aria-hidden="true" />
          </button>
        </div>
      </section>

      <div className="bhk-m-pills" role="tablist" aria-label="Quick flat filters">
        {QUICK_PILLS.map((pill) => (
          <button
            key={pill.id}
            type="button"
            role="tab"
            aria-selected={activePill === pill.id}
            className={`bhk-m-pill ${activePill === pill.id ? 'active' : ''}`}
            onClick={() => setActivePill(pill.id)}
          >
            {pill.label}
          </button>
        ))}
      </div>

      <div className="bhk-m-area-rail" aria-label="Browse by Navi Mumbai area">
        <button
          type="button"
          className={`bhk-m-area-item ${selectedArea === 'all' ? 'active' : ''}`}
          onClick={() => setSelectedArea('all')}
        >
          <span className="bhk-m-area-thumb">
            <img src={heroLiving} alt="All Navi Mumbai areas" />
          </span>
          <span className="bhk-m-area-label">All</span>
        </button>
        {neighbourhoods.map((area) => (
          <button
            key={area.slug}
            type="button"
            className={`bhk-m-area-item ${selectedArea === area.slug ? 'active' : ''}`}
            onClick={() => setSelectedArea(area.slug)}
          >
            <span className="bhk-m-area-thumb">
              <img src={area.image} alt={area.name} />
            </span>
            <span className="bhk-m-area-label">
              {area.slug === 'cbd-belapur' ? 'Belapur' : area.name}
            </span>
          </button>
        ))}
      </div>

      <div className="bhk-m-sec-row">
        <h2 className="bhk-m-sec-title">Verified flats</h2>
        <div className="bhk-m-sec-right">
          <span className="bhk-m-sec-count">
            {loading ? 'Loading...' : `${filteredItems.length} live`}
          </span>
          <Link to="/map" className="bhk-m-sec-link">
            Map view →
          </Link>
        </div>
      </div>

      <div className="bhk-m-feed">
        {loading && items.length === 0 ? (
          <>
            <div className="bhk-m-skeleton-card" aria-hidden="true" />
            <div className="bhk-m-skeleton-card" aria-hidden="true" />
          </>
        ) : error ? (
          <p className="bhk-m-empty">{error}</p>
        ) : filteredItems.length === 0 ? (
          <div className="bhk-m-empty">
            <p>No flats match your filters right now.</p>
            {(searchQuery || selectedArea !== 'all' || activePill !== 'all' || hasCustomFilters) && (
              <button
                type="button"
                className="bhk-m-reset-inline"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedArea('all');
                  setActivePill('all');
                  setSelectedBhk('Any');
                  setMaxBudget(100000);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          filteredItems.map((item) => {
            const rentShare = getRentPerPerson(item);
            const depositShare = item.cost_summary?.deposit_share ?? 0;
            const brokerageShare = item.cost_summary?.brokerage_share ?? 0;
            const phone = item.owner_summary?.contact_phone || DEFAULT_CONTACT_PHONE;
            const locFallback =
              neighbourhoods.find(
                (n) =>
                  n.slug.toLowerCase() === (item.locality?.slug || '').toLowerCase() ||
                  n.name.toLowerCase() === (item.locality?.name || '').toLowerCase()
              )?.image || heroLiving;
            const cover = failedImages[item.id]
              ? locFallback
              : getCardCoverUrl(item, neighbourhoods);
            const subtitle = `${formatBhkLabel(item.bhk_type)} · ${formatFurnishingLabel(
              item.furnishing_status
            )} · ${item.nearby_landmark || item.display_address || item.locality?.name || 'Navi Mumbai'}`;

            return (
              <article
                key={item.id}
                className="bhk-m-card"
                onClick={() => navigate(`/flats/${item.id}`)}
              >
                <div className="bhk-m-card-img">
                  <img
                    src={cover}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                  />
                  <div className="bhk-m-img-scrim" aria-hidden="true" />
                  <div className="bhk-m-badges">
                    {item.is_verified && (
                      <span className="bhk-m-badge bhk-m-badge-v">✓ Verified</span>
                    )}
                    {item.preferred_gender === 'female' && (
                      <span className="bhk-m-badge bhk-m-badge-f">For Females</span>
                    )}
                    {item.preferred_gender === 'male' && (
                      <span className="bhk-m-badge bhk-m-badge-m">For Males</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className={`bhk-m-heart ${item.is_saved ? 'saved' : ''}`}
                    onClick={(e) => handleToggleSave(e, item)}
                    aria-label={item.is_saved ? 'Remove from saved' : 'Save flat'}
                  >
                    <Heart
                      size={16}
                      fill={item.is_saved ? 'currentColor' : 'none'}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </button>
                  <div className="bhk-m-media-meta">
                    <span className="bhk-m-media-pill">
                      {item.available_rooms} {item.available_rooms === 1 ? 'room' : 'rooms'} vacant
                    </span>
                    {item.video_url ? (
                      <span className="bhk-m-media-pill bhk-m-media-video">
                        <Play size={11} fill="currentColor" aria-hidden="true" />
                        Video tour
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="bhk-m-card-body">
                  <div className="bhk-m-card-info">
                    <div className="bhk-m-card-text">
                      <h3 className="bhk-m-card-name">{item.title}</h3>
                      <p className="bhk-m-card-meta">
                        <MapPin size={12} aria-hidden="true" />
                        <span>{subtitle}</span>
                      </p>
                    </div>
                    <div className="bhk-m-card-price">
                      {formatINR(rentShare)}
                      <small>/person</small>
                    </div>
                  </div>

                  <div className="bhk-m-card-foot">
                    <div className="bhk-m-cost-pills">
                      <span className="bhk-m-cost-chip">
                        Deposit {depositShare > 0 ? formatINR(depositShare) : '—'}
                      </span>
                      <span
                        className={`bhk-m-cost-chip ${brokerageShare <= 0 ? 'is-zero' : ''}`}
                      >
                        {brokerageShare <= 0
                          ? '₹0 brokerage'
                          : `Brok. ${formatINR(brokerageShare)}`}
                      </span>
                    </div>
                    <a
                      href={`tel:${phone.replace(/\s+/g, '')}`}
                      className="bhk-m-call-btn"
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Call ${phone}`}
                    >
                      <Phone size={12} aria-hidden="true" />
                      <span>Call</span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      <div className="bhk-m-menu-list" aria-label="Platform details and support">
        <button type="button" className="bhk-m-menu-row" onClick={() => setOpenSheet('verify')}>
          <span>How listings are verified</span>
          <span className="bhk-m-menu-arrow" aria-hidden="true">
            ›
          </span>
        </button>
        <button type="button" className="bhk-m-menu-row" onClick={() => setOpenSheet('reviews')}>
          <span>Student reviews</span>
          <span className="bhk-m-menu-arrow" aria-hidden="true">
            ›
          </span>
        </button>
        <button type="button" className="bhk-m-menu-row" onClick={() => setOpenSheet('faq')}>
          <span>FAQs &amp; brokerage</span>
          <span className="bhk-m-menu-arrow" aria-hidden="true">
            ›
          </span>
        </button>
        <button type="button" className="bhk-m-menu-row" onClick={() => setOpenSheet('about')}>
          <span>About findmeflats</span>
          <span className="bhk-m-menu-arrow" aria-hidden="true">
            ›
          </span>
        </button>
      </div>

      {openSheet && (
        <div
          className="bhk-m-backdrop open"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenSheet(null);
          }}
        >
          <div className="bhk-m-sheet">
            <div className="bhk-m-sheet-handle" />

            {openSheet === 'filters' && (
              <>
                <div className="bhk-m-sheet-head">
                  <h3>Filters</h3>
                  <button
                    type="button"
                    className="bhk-m-close-x"
                    onClick={() => setOpenSheet(null)}
                    aria-label="Close filters"
                  >
                    ×
                  </button>
                </div>
                <div className="bhk-m-fg">
                  <label>BHK</label>
                  <div className="bhk-m-chip-wrap">
                    {BHK_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`bhk-m-chip ${draftBhk === opt.value ? 'active' : ''}`}
                        onClick={() => setDraftBhk(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bhk-m-fg">
                  <label htmlFor="mobile-max-budget">
                    Max budget: <span>{formatINR(draftBudget)}</span>
                  </label>
                  <input
                    id="mobile-max-budget"
                    className="bhk-m-slider"
                    type="range"
                    min={2000}
                    max={100000}
                    step={500}
                    value={draftBudget}
                    onChange={(e) => setDraftBudget(Number(e.target.value))}
                  />
                </div>
                <div className="bhk-m-sheet-actions">
                  <button type="button" className="bhk-m-btn-sec" onClick={resetFilterSheet}>
                    Reset
                  </button>
                  <button type="button" className="bhk-m-btn-full" onClick={applyFilterSheet}>
                    Apply
                  </button>
                </div>
              </>
            )}

            {openSheet === 'verify' && (
              <>
                <div className="bhk-m-sheet-head">
                  <h3>How we verify</h3>
                  <button
                    type="button"
                    className="bhk-m-close-x"
                    onClick={() => setOpenSheet(null)}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>
                <div className="bhk-m-detail-item">
                  <strong>Unedited walkthroughs</strong>
                  <span>Real room photographs &amp; owner video tours before visiting.</span>
                </div>
                <div className="bhk-m-detail-item">
                  <strong>Per-person cost split</strong>
                  <span>Rent, deposit, maintenance &amp; shared brokerage disclosed upfront.</span>
                </div>
                <div className="bhk-m-detail-item">
                  <strong>Gender safety</strong>
                  <span>Female-preferred homes &amp; flatmate matches stay strictly isolated.</span>
                </div>
                <a href="tel:+919699201559" className="bhk-m-btn-full bhk-m-sheet-cta">
                  Helpline: +91 96992 01559
                </a>
              </>
            )}

            {openSheet === 'reviews' && (
              <>
                <div className="bhk-m-sheet-head">
                  <h3>Student reviews</h3>
                  <button
                    type="button"
                    className="bhk-m-close-x"
                    onClick={() => setOpenSheet(null)}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>
                {testimonials.map((t) => (
                  <div key={t.id} className="bhk-m-detail-item">
                    <strong>
                      {t.name} · {t.role}
                    </strong>
                    <span>“{t.quote}”</span>
                  </div>
                ))}
                <Link
                  to="/reviews"
                  className="bhk-m-btn-sec bhk-m-sheet-cta"
                  onClick={() => setOpenSheet(null)}
                >
                  Read all reviews
                </Link>
              </>
            )}

            {openSheet === 'faq' && (
              <>
                <div className="bhk-m-sheet-head">
                  <h3>FAQs &amp; brokerage</h3>
                  <button
                    type="button"
                    className="bhk-m-close-x"
                    onClick={() => setOpenSheet(null)}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>
                {faqs.map((item) => (
                  <div key={item.q} className="bhk-m-detail-item">
                    <strong>{item.q}</strong>
                    <span>{item.a}</span>
                  </div>
                ))}
              </>
            )}

            {openSheet === 'about' && (
              <>
                <div className="bhk-m-sheet-head">
                  <h3>About findmeflats.</h3>
                  <button
                    type="button"
                    className="bhk-m-close-x"
                    onClick={() => setOpenSheet(null)}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>
                <p className="bhk-m-detail-p">
                  Built by <strong>Niraj Patil</strong> &amp; <strong>Siddhant Sonarkar</strong>, 2
                  Navi Mumbai college students, for transparent, verified flat hunting from Kharghar
                  to Vashi.
                </p>
                <div className="bhk-m-detail-item">
                  <strong>Support hours</strong>
                  <span>Daily 9 AM – 9 PM IST</span>
                </div>
                <a href="tel:+919699201559" className="bhk-m-btn-full bhk-m-sheet-cta">
                  Call +91 96992 01559
                </a>
              </>
            )}
          </div>
        </div>
      )}

      {toastMsg ? (
        <div className="bhk-m-toast show" role="status" aria-live="polite">
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}
