import { Heart, MapPin, Phone, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  runAIFlatHunter,
  type AIRecommendedProperty,
  type ExtractedRequirements,
} from '../api/aiHunter';
import type { SeekerCard } from '../api/flatmates';
import {
  DEFAULT_CONTACT_PHONE,
  fetchLocalities,
  fetchProperties,
  fetchSavedProperties,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  toggleSavedProperty,
  type Locality,
  type PropertyItem,
} from '../api/properties';
import { useAuth } from '../context/AuthContext';
import { NaviMumbaiListingsMap } from './PropertyMap';

export function FlatsExplorer({
  embedded = false,
  initialViewMode = 'list',
}: {
  embedded?: boolean;
  initialViewMode?: 'list' | 'map';
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const [localities, setLocalities] = useState<Locality[]>([]);
  const [properties, setProperties] = useState<(PropertyItem | AIRecommendedProperty)[]>([]);
  const [extracted, setExtracted] = useState<ExtractedRequirements | null>(null);
  const [emptyStateMsg, setEmptyStateMsg] = useState<string | null>(null);
  const [suggestedFlatmates, setSuggestedFlatmates] = useState<SeekerCard[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'map'>(initialViewMode);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode]);

  const isAiMode = searchParams.get('ai') === '1';
  const q = searchParams.get('q') || '';
  const locality = searchParams.get('locality') || '';
  const bhkType = searchParams.get('bhk_type') || '';
  const furnishing = searchParams.get('furnishing_status') || '';
  const preferredGender = searchParams.get('preferred_gender') || '';
  const maxRent = searchParams.get('max_rent') || '';
  const ordering = searchParams.get('ordering') || '';
  const page = Number(searchParams.get('page') || '1') || 1;
  const [sliderRent, setSliderRent] = useState<number>(
    maxRent && Number(maxRent) < 100000 ? Math.max(2000, Number(maxRent)) : 100000
  );

  useEffect(() => {
    setSliderRent(
      maxRent && Number(maxRent) < 100000 ? Math.max(2000, Number(maxRent)) : 100000
    );
  }, [maxRent]);

  useEffect(() => {
    fetchLocalities().then(setLocalities).catch(() => {});
  }, []);

  useEffect(() => {
    if (
      embedded &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 820px)').matches
    ) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    setEmptyStateMsg(null);

    if (isAiMode && q.trim().length >= 4 && !savedOnly) {
      runAIFlatHunter(q.trim())
        .then((res) => {
          if (!active) return;
          setProperties(res.results);
          setTotalCount(res.count);
          setExtracted(res.extracted_criteria);
          setEmptyStateMsg(res.empty_state_message);
          setSuggestedFlatmates(res.suggested_flatmates || []);
          setHasNext(false);
          setHasPrev(false);
        })
        .catch((err) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : 'AI Flat Hunter failed.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    setExtracted(null);
    setSuggestedFlatmates([]);
    const req = savedOnly
      ? fetchSavedProperties()
      : fetchProperties({
          q,
          locality,
          bhk_type: bhkType,
          furnishing_status: furnishing,
          preferred_gender: preferredGender,
          max_rent: maxRent,
          ordering,
          page,
        });

    req
      .then((res) => {
        if (!active) return;
        setProperties(res.results);
        setTotalCount(res.count);
        setHasNext(Boolean(res.next));
        setHasPrev(Boolean(res.previous));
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
  }, [isAiMode, q, locality, bhkType, furnishing, preferredGender, maxRent, ordering, page, savedOnly]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete('ai');
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next, { preventScrollReset: true });
  };

  const handleBookmark = async (item: PropertyItem) => {
    if (!user) {
      navigate('/auth', { state: { from: location.pathname } });
      return;
    }
    try {
      const nextSaved = await toggleSavedProperty(item.id, item.is_saved);
      setProperties((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, is_saved: nextSaved } : p))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bookmark.');
    }
  };

  const hasActiveFilter = Boolean(
    isAiMode || q || locality || bhkType || furnishing || preferredGender || maxRent || ordering || savedOnly
  );

  return (
    <section id="all-flats" className="bhk-stack">
      <div className="bhk-list-header">
        <div>
          {embedded ? (
            <h2 className="bhk-section-title" style={{ margin: '0 0 4px' }}>
              All verified flats &amp; PGs in Navi Mumbai
            </h2>
          ) : (
            <h1 style={{ margin: '0 0 4px', fontSize: 24 }}>
              {viewMode === 'map' ? 'Navi Mumbai Map View' : 'Recommended flats'}
            </h1>
          )}
          <p style={{ margin: 0, fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
            {loading
              ? isAiMode
                ? 'Analyzing your requirements and ranking verified flats...'
                : 'Loading verified active listings...'
              : `${totalCount} verified ${totalCount === 1 ? 'listing' : 'listings'} available`}
          </p>
        </div>

        <div className="bhk-inline-badges">
          <button
            type="button"
            className={`bhk-chip ${preferredGender === 'female' ? 'selected' : ''}`}
            onClick={() =>
              updateParam('preferred_gender', preferredGender === 'female' ? '' : 'female')
            }
          >
            Females only
          </button>
          <button
            type="button"
            className={`bhk-chip ${viewMode === 'map' ? 'selected' : ''}`}
            onClick={() => setViewMode((v) => (v === 'list' ? 'map' : 'list'))}
          >
            {viewMode === 'map' ? 'List view' : 'Map view'}
          </button>
          {user && (
            <button
              type="button"
              className={`bhk-chip ${savedOnly ? 'selected' : ''}`}
              onClick={() => setSavedOnly((v) => !v)}
            >
              Liked
            </button>
          )}
          <button
            type="button"
            className="bhk-chip"
            onClick={() => setShowFilters((v) => !v)}
          >
            {showFilters ? 'Hide filters' : 'Refine search'}
          </button>
          {hasActiveFilter && (
            <button
              type="button"
              className="bhk-chip"
              onClick={() => {
                setSavedOnly(false);
                setSearchParams({}, { preventScrollReset: true });
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {extracted && (
        <div className="bhk-chips-row" style={{ margin: 0 }}>
          {extracted.bhk_types.map((b) => (
            <span key={b} className="bhk-tag-warm">
              {formatBhkLabel(b)}
            </span>
          ))}
          {extracted.localities.map((loc) => (
            <span key={loc} className="bhk-tag-warm" style={{ textTransform: 'capitalize' }}>
              {loc.replace('-', ' ')}
            </span>
          ))}
          {extracted.max_budget && (
            <span className="bhk-tag-warm">
              Under {formatINR(extracted.max_budget)}
              {extracted.budget_scope === 'per_person' ? '/person' : ''}
            </span>
          )}
          {extracted.furnishing_status && (
            <span className="bhk-tag-warm">
              {formatFurnishingLabel(extracted.furnishing_status)}
            </span>
          )}
        </div>
      )}

      {showFilters && (
        <div className="bhk-card">
          <div className="bhk-filters-grid">
            <label className="bhk-field">
              <span className="bhk-label">Search keyword / landmark</span>
              <input
                className="bhk-input"
                value={q}
                placeholder="e.g. DY Patil, Belpada, Sector 13"
                onChange={(e) => updateParam('q', e.target.value)}
              />
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Locality</span>
              <select
                className="bhk-input"
                value={locality}
                onChange={(e) => updateParam('locality', e.target.value)}
              >
                <option value="">All Navi Mumbai</option>
                {localities.map((loc) => (
                  <option key={loc.id} value={loc.slug}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Flat / PG type</span>
              <select
                className="bhk-input"
                value={bhkType}
                onChange={(e) => updateParam('bhk_type', e.target.value)}
              >
                <option value="">Any BHK / PG</option>
                <option value="pg">PG / Hostel</option>
                <option value="1rk">1 RK</option>
                <option value="1bhk">1 BHK</option>
                <option value="2bhk">2 BHK</option>
                <option value="3bhk">3 BHK</option>
              </select>
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Furnishing</span>
              <select
                className="bhk-input"
                value={furnishing}
                onChange={(e) => updateParam('furnishing_status', e.target.value)}
              >
                <option value="">Any</option>
                <option value="fully_furnished">Fully Furnished</option>
                <option value="semi_furnished">Semi-Furnished</option>
                <option value="unfurnished">Unfurnished</option>
              </select>
            </label>

            <label className="bhk-field">
              <span className="bhk-label">Gender preference</span>
              <select
                className="bhk-input"
                value={preferredGender}
                onChange={(e) => updateParam('preferred_gender', e.target.value)}
              >
                <option value="">All Listings</option>
                <option value="female">Females only</option>
                <option value="male">Males only</option>
              </select>
            </label>

            <div className="bhk-field">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <label htmlFor="flats-budget-range" className="bhk-label">
                  Max monthly budget
                </label>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--bhk-primary)' }}>
                  {sliderRent >= 100000 ? 'Any (₹2k – ₹1L)' : `Up to ${formatINR(sliderRent)}`}
                </span>
              </div>
              <input
                id="flats-budget-range"
                type="range"
                className="bhk-budget-range"
                min={2000}
                max={100000}
                step={1000}
                value={sliderRent}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setSliderRent(val);
                  updateParam('max_rent', val >= 100000 ? '' : String(val));
                }}
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 10,
                  color: 'var(--bhk-text-secondary)',
                }}
              >
                <span>₹2,000</span>
                <span>₹1,00,000</span>
              </div>
            </div>

            <label className="bhk-field">
              <span className="bhk-label">Sort by</span>
              <select
                className="bhk-input"
                value={ordering}
                onChange={(e) => updateParam('ordering', e.target.value)}
              >
                <option value="">Recommended &amp; verified</option>
                <option value="rent_asc">Rent: Low to High</option>
                <option value="rent_desc">Rent: High to Low</option>
                <option value="recently_confirmed">Recently confirmed</option>
              </select>
            </label>
          </div>
        </div>
      )}

      {error && <div className="bhk-alert bhk-alert-error">{error}</div>}

      {loading ? (
        <div className="bhk-card">
          <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>
            Loading verified properties...
          </p>
        </div>
      ) : properties.length === 0 ? (
        <div className="bhk-card">
          <h3 style={{ marginTop: 0, fontSize: 18 }}>No active flats match right now</h3>
          <p style={{ color: 'var(--bhk-text-secondary)' }}>
            {emptyStateMsg ||
              'Try clearing some filters or broadening your budget and locality selection.'}
          </p>
          <button
            type="button"
            className="bhk-btn-outline"
            onClick={() => {
              setSavedOnly(false);
              setSearchParams({}, { preventScrollReset: true });
            }}
          >
            Browse all active flats
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <NaviMumbaiListingsMap properties={properties} />
      ) : (
        <div className="bhk-property-grid">
          {properties.map((item) => {
            const primaryImg = item.images.find((i) => i.is_primary) || item.images[0];
            const reason = 'recommendation_reason' in item ? item.recommendation_reason : null;
            return (
              <article
                key={item.id}
                className="bhk-property-card"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a, button')) return;
                  navigate(`/flats/${item.id}`);
                }}
              >
                <div className="bhk-property-media">
                  {primaryImg && !failedImages[primaryImg.id] ? (
                    <img
                      src={primaryImg.image_url}
                      alt={item.title}
                      className="bhk-property-img"
                      referrerPolicy="no-referrer"
                      decoding="async"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [primaryImg.id]: true }))
                      }
                    />
                  ) : (
                    <div className="bhk-property-placeholder">
                      <span>
                        {formatBhkLabel(item.bhk_type)} • {item.locality.name}
                      </span>
                    </div>
                  )}

                  {item.is_verified && <span className="bhk-verified-overlay">✓ Verified</span>}
                  {item.video_url ? (
                    <span className="bhk-video-overlay">
                      <Play size={11} fill="currentColor" aria-hidden="true" />
                      Video tour
                    </span>
                  ) : null}

                  <button
                    type="button"
                    className="bhk-bookmark-btn"
                    aria-label={item.is_saved ? 'Unlike property' : 'Like property'}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleBookmark(item);
                    }}
                  >
                    <Heart
                      size={16}
                      strokeWidth={2.1}
                      fill={item.is_saved ? '#e65a24' : 'none'}
                      color={item.is_saved ? '#e65a24' : 'currentColor'}
                    />
                  </button>
                </div>

                <div className="bhk-property-body">
                  <div className="bhk-property-top-row">
                    <div>
                      <h3 className="bhk-property-title">{item.title}</h3>
                      <p className="bhk-property-sub">
                        <MapPin size={12} aria-hidden="true" />
                        <span>
                          {formatBhkLabel(item.bhk_type)} • {item.locality.name} ·{' '}
                          {item.nearby_landmark || item.display_address}
                        </span>
                      </p>
                    </div>
                    <div className="bhk-property-price-col">
                      <strong>{formatINR(item.cost_summary.monthly_rent_share)}</strong>
                      <span>/person</span>
                      <div className="bhk-est-total">
                        Est. total {formatINR(item.cost_summary.total_estimated_monthly_per_person)}
                        /mo
                      </div>
                    </div>
                  </div>

                  <div className="bhk-chips-row" style={{ margin: '10px 0' }}>
                    <span className="bhk-tag-warm">
                      {formatFurnishingLabel(item.furnishing_status)}
                    </span>
                    <span className="bhk-tag-warm">
                      {item.available_rooms} {item.available_rooms === 1 ? 'room' : 'rooms'} vacant
                    </span>
                    <span className="bhk-tag-warm">
                      Deposit{' '}
                      {item.cost_summary.deposit_share > 0
                        ? formatINR(item.cost_summary.deposit_share)
                        : '—'}
                    </span>
                    <span
                      className={`bhk-tag-warm ${
                        item.cost_summary.brokerage_share <= 0 ? 'is-zero-brok' : ''
                      }`}
                    >
                      {item.cost_summary.brokerage_share <= 0
                        ? '₹0 brokerage'
                        : `Brokerage ${formatINR(item.cost_summary.brokerage_share)}`}
                    </span>
                    {(item.preferred_gender === 'female' || item.preferred_gender === 'male') && (
                      <strong className="bhk-tag-gender">
                        {item.preferred_gender === 'female' ? 'For Females' : 'For Males'}
                      </strong>
                    )}
                  </div>

                  {reason && (
                    <div className="bhk-reason-box">
                      <span className="bhk-check-icon">✓</span>
                      <span>{reason}</span>
                    </div>
                  )}

                  <div className="bhk-property-actions" style={{ marginTop: 'auto' }}>
                    <a
                      href={`tel:${(item.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE).replace(/\s+/g, '')}`}
                      className="bhk-btn-outline"
                      style={{ flex: 1, gap: 6 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Phone size={14} aria-hidden="true" />
                      <span>{item.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE}</span>
                    </a>
                    <Link
                      to={`/flats/${item.id}`}
                      className="bhk-btn-primary"
                      style={{ flex: 1, padding: '10px 14px' }}
                    >
                      View details →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {suggestedFlatmates.length > 0 && (
        <div className="bhk-card">
          <div className="bhk-list-header" style={{ marginBottom: 8 }}>
            <h3 style={{ margin: 0, fontSize: 17 }}>Compatible flatmates for your search</h3>
            <Link to="/matches" className="bhk-btn-outline">
              Explore all matches →
            </Link>
          </div>
          <div className="bhk-chips-row" style={{ margin: 0 }}>
            {suggestedFlatmates.map((mate) => (
              <span key={mate.id} className="bhk-tag-warm">
                {mate.full_name} · {mate.compatibility.score}% compatible
              </span>
            ))}
          </div>
        </div>
      )}

      {!savedOnly && !isAiMode && (hasPrev || hasNext) && (
        <div className="bhk-pagination">
          <button
            type="button"
            className="bhk-btn-outline"
            disabled={!hasPrev}
            onClick={() => updateParam('page', String(Math.max(1, page - 1)))}
          >
            ← Previous
          </button>
          <span style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>Page {page}</span>
          <button
            type="button"
            className="bhk-btn-outline"
            disabled={!hasNext}
            onClick={() => updateParam('page', String(page + 1))}
          >
            Next →
          </button>
        </div>
      )}
    </section>
  );
}
