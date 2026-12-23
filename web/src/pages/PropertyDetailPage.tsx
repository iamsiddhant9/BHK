import { ChevronLeft, ChevronRight, Heart, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { createPropertyEnquiry } from '../api/messaging';
import { fetchCostBreakdown, submitReport } from '../api/moderation';
import {
  DEFAULT_CONTACT_PHONE,
  fetchPropertyDetail,
  formatBhkLabel,
  formatFurnishingLabel,
  formatINR,
  toggleSavedProperty,
  type CostSummary,
  type PropertyItem,
} from '../api/properties';
import { useAuth } from '../context/AuthContext';
import { PropertyLocationMap } from '../components/PropertyMap';

export function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [costBreakdown, setCostBreakdown] = useState<CostSummary | null>(null);
  const [splitCount, setSplitCount] = useState(2);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [showVideoTour, setShowVideoTour] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEnquiryForm, setShowEnquiryForm] = useState(false);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportMsg, setReportMsg] = useState<string | null>(null);
  const [enquiryMsg, setEnquiryMsg] = useState(
    'Hi, I am interested in this flat and would like to schedule a visit.'
  );
  const [visitDate, setVisitDate] = useState('');
  const [sendingEnquiry, setSendingEnquiry] = useState(false);
  const [enquiryError, setEnquiryError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    fetchPropertyDetail(id)
      .then((data) => {
        setProperty(data);
        setCostBreakdown(data.cost_summary);
        setSplitCount(data.cost_summary.occupant_divisor || 1);
        setActiveImageIndex(0);
        setShowVideoTour(false);
        setLightboxOpen(false);
        setLightboxZoomed(false);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Property could not be loaded.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!lightboxOpen || !property) return;
    const total = property.images.length;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowRight' && total > 1) {
        setLightboxZoomed(false);
        setActiveImageIndex((idx) => (idx + 1) % total);
      } else if (e.key === 'ArrowLeft' && total > 1) {
        setLightboxZoomed(false);
        setActiveImageIndex((idx) => (idx - 1 + total) % total);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen, property]);

  const handleSplitChange = async (nextCount: number) => {
    setSplitCount(nextCount);
    if (!property) return;
    try {
      const updated = await fetchCostBreakdown(property.id, nextCount);
      setCostBreakdown(updated);
    } catch {
      // Keep previous breakdown if transient error
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!property || !reportReason.trim()) return;
    await submitReport({
      target_type: 'property',
      target_id: property.id,
      reason: reportReason.trim(),
    });
    setShowReportForm(false);
    setReportReason('');
    setReportMsg('Thank you. Your report has been queued for admin moderation.');
  };

  if (loading) {
    return (
      <div className="bhk-card">
        <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>Loading property details...</p>
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="bhk-card">
        <h1 style={{ marginTop: 0 }}>Listing unavailable</h1>
        <p style={{ color: 'var(--bhk-text-secondary)' }}>{error}</p>
        <button type="button" className="bhk-btn-outline" onClick={() => navigate('/flats')}>
          ← Back to flats
        </button>
      </div>
    );
  }

  const activeImage = property.images[activeImageIndex] || property.images[0];
  const confirmedDate = new Date(property.last_confirmed_at).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const handleBookmark = async () => {
    if (!user) {
      navigate('/auth', { state: { from: `/flats/${property.id}` } });
      return;
    }
    const nextSaved = await toggleSavedProperty(property.id, property.is_saved);
    setProperty((prev) => (prev ? { ...prev, is_saved: nextSaved } : prev));
  };

  const handleOpenEnquiry = () => {
    if (!user) {
      navigate('/auth', { state: { from: `/flats/${property.id}` } });
      return;
    }
    setShowEnquiryForm(true);
  };

  const handleSendEnquiry = async (e: FormEvent) => {
    e.preventDefault();
    setSendingEnquiry(true);
    setEnquiryError(null);
    try {
      const created = await createPropertyEnquiry(property.id, {
        message: enquiryMsg.trim(),
        preferred_visit_date: visitDate || null,
      });
      if (created.conversation_id) {
        navigate(`/chats?conversation=${created.conversation_id}`);
      } else {
        setShowEnquiryForm(false);
      }
    } catch (err) {
      setEnquiryError(err instanceof Error ? err.message : 'Could not send enquiry.');
    } finally {
      setSendingEnquiry(false);
    }
  };

  const handleBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) {
      navigate(-1);
      return;
    }
    navigate('/flats');
  };

  return (
    <section className="bhk-detail-shell">
      <div className="bhk-detail-topbar">
        <button
          type="button"
          className="bhk-icon-circle"
          aria-label="Go back"
          onClick={handleBack}
        >
          ←
        </button>
        <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Property details</h1>
        <button
          type="button"
          className="bhk-icon-circle"
          aria-label={property.is_saved ? 'Unlike property' : 'Like property'}
          onClick={() => void handleBookmark()}
        >
          <Heart
            size={17}
            strokeWidth={2.1}
            fill={property.is_saved ? '#e65a24' : 'none'}
            color={property.is_saved ? '#e65a24' : 'currentColor'}
          />
        </button>
      </div>

      <div className="bhk-detail-hero">
        {showVideoTour && property.video_url ? (
          <video
            src={property.video_url}
            controls
            autoPlay
            playsInline
            preload="metadata"
            poster={property.images[0]?.image_url}
            className="bhk-detail-hero-video"
          />
        ) : activeImage ? (
          <button
            type="button"
            className="bhk-detail-hero-btn"
            aria-label="View full screen photo"
            onClick={() => {
              setLightboxZoomed(false);
              setLightboxOpen(true);
            }}
          >
            <img
              src={activeImage.image_url}
              alt={property.title}
              className="bhk-detail-hero-img"
              referrerPolicy="no-referrer"
            />
            <span className="bhk-detail-expand-pill">
              <Maximize2 size={14} aria-hidden="true" />
              <span>
                Full view
                {property.images.length > 1
                  ? ` (${activeImageIndex + 1}/${property.images.length})`
                  : ''}
              </span>
            </span>
          </button>
        ) : (
          <div className="bhk-property-placeholder" style={{ height: 240, borderRadius: 16 }}>
            <span>{property.title}</span>
          </div>
        )}
      </div>

      {(property.images.length > 1 || property.video_url) && (
        <div className="bhk-thumb-strip">
          {property.video_url && (
            <button
              type="button"
              className={`bhk-thumb-btn bhk-thumb-video-btn ${showVideoTour ? 'active' : ''}`}
              onClick={() => setShowVideoTour(true)}
            >
              <span>▶ Video tour</span>
            </button>
          )}
          {property.images.map((img, index) => (
            <button
              key={img.id}
              type="button"
              className={`bhk-thumb-btn ${!showVideoTour && index === activeImageIndex ? 'active' : ''}`}
              onClick={() => {
                setShowVideoTour(false);
                setActiveImageIndex(index);
              }}
            >
              <img
                src={img.image_url}
                alt={img.caption || `Photo ${index + 1}`}
                referrerPolicy="no-referrer"
              />
            </button>
          ))}
        </div>
      )}

      <div className="bhk-detail-status-row">
        {property.is_verified ? (
          <span className="bhk-status-pill bhk-status-ok">✓ Owner &amp; address verified</span>
        ) : (
          <span className="bhk-tag-warm">Last confirmed {confirmedDate}</span>
        )}
        <div className="bhk-inline-badges">
          {(property.preferred_gender === 'female' || property.preferred_gender === 'male') && (
            <strong className="bhk-tag-gender">
              {property.preferred_gender === 'female' ? 'For Females' : 'For Males'}
            </strong>
          )}
          {property.video_url && (
            <button
              type="button"
              className="bhk-chip"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => setShowVideoTour((prev) => !prev)}
            >
              {showVideoTour ? 'View photos' : '▶ Watch walkthrough video'}
            </button>
          )}
          <span style={{ fontSize: 13, color: 'var(--bhk-text-secondary)' }}>
            {property.available_rooms} {property.available_rooms === 1 ? 'room' : 'rooms'} in{' '}
            {formatBhkLabel(property.bhk_type)}
          </span>
        </div>
      </div>

      <div>
        <h2 style={{ margin: '0 0 4px', fontSize: 22 }}>{property.title}</h2>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--bhk-text-secondary)' }}>
          {property.display_address} · {property.locality.city}
        </p>
      </div>

      <div className="bhk-card">
        <div className="bhk-list-header" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Complete rental cost calculator</h3>
          <div className="bhk-inline-badges">
            <span style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>Flatmates:</span>
            {[1, 2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                className={`bhk-chip ${splitCount === count ? 'selected' : ''}`}
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => void handleSplitChange(count)}
              >
                {count}
              </button>
            ))}
          </div>
        </div>

        {costBreakdown && (
          <div className="bhk-cost-rows">
            <div className="bhk-cost-row">
              <span>
                Your rent share (1/{costBreakdown.occupant_divisor} of{' '}
                {formatINR(costBreakdown.monthly_rent_flat ?? property.monthly_rent)})
              </span>
              <span>{formatINR(costBreakdown.monthly_rent_share)}</span>
            </div>
            <div className="bhk-cost-row">
              <span>Society maintenance (your share)</span>
              <span>{formatINR(costBreakdown.maintenance_share)}</span>
            </div>
            <div className="bhk-cost-row">
              <span>Wi-Fi &amp; electricity (est. share)</span>
              <span>{formatINR(costBreakdown.utilities_estimate_share)}</span>
            </div>
            <div className="bhk-cost-divider" />
            <div className="bhk-cost-row bhk-cost-total">
              <strong>Total estimated monthly (your share)</strong>
              <strong>{formatINR(costBreakdown.total_estimated_monthly_per_person)}/mo</strong>
            </div>
            <div className="bhk-cost-divider" />
            <div className="bhk-cost-row" style={{ fontSize: 13 }}>
              <span>Refundable security deposit (your share)</span>
              <span>{formatINR(costBreakdown.deposit_share)}</span>
            </div>
            <div className="bhk-cost-row" style={{ fontSize: 13 }}>
              <span>Brokerage (your share)</span>
              <span>{formatINR(costBreakdown.brokerage_share)}</span>
            </div>
            <div className="bhk-cost-row" style={{ fontSize: 13 }}>
              <span>Moving &amp; one-time charges (your share)</span>
              <span>{formatINR(costBreakdown.moving_and_other_share)}</span>
            </div>
            <div className="bhk-cost-row">
              <strong>Total upfront move-in payment (your share)</strong>
              <strong>{formatINR(costBreakdown.total_initial_payment_per_person)}</strong>
            </div>
          </div>
        )}
      </div>

      <div className="bhk-card bhk-detail-sections">
        <div>
          <h3 className="bhk-section-heading">Amenities &amp; furnishing</h3>
          <p className="bhk-section-body">
            {formatFurnishingLabel(property.furnishing_status)}
            {property.amenities.length > 0
              ? ` · ${property.amenities.map((a) => a.name).join(', ')}`
              : ''}
          </p>
        </div>

        <div className="bhk-cost-divider" />

        <div>
          <h3 className="bhk-section-heading">House rules &amp; description</h3>
          <p className="bhk-section-body">
            {property.house_rules.length > 0
              ? property.house_rules.join(' · ')
              : property.description}
          </p>
        </div>

        <div className="bhk-cost-divider" />

        <div>
          <h3 className="bhk-section-heading">Nearby transport &amp; college</h3>
          <p className="bhk-section-body" style={{ marginBottom: 12 }}>
            {property.nearby_landmark || `${property.locality.name}, ${property.locality.city}`}
          </p>
          <PropertyLocationMap
            latitude={property.latitude}
            longitude={property.longitude}
            label={property.title}
          />
        </div>
      </div>

      <div className="bhk-card bhk-owner-card">
        <div className="bhk-profile-identity">
          <div className="bhk-avatar-fallback" style={{ width: 44, height: 44, fontSize: 16 }}>
            {property.owner_summary.is_verified ? '✓' : 'O'}
          </div>
          <div>
            <strong style={{ display: 'block', fontSize: 14 }}>
              {property.owner_summary.is_verified ? 'Verified property owner' : 'Property owner'}
            </strong>
            <span style={{ fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
              Contact: {property.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE}
            </span>
          </div>
        </div>

        <div className="bhk-inline-badges">
          <a
            href={`tel:${(property.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE).replace(/\s+/g, '')}`}
            className="bhk-btn-primary"
            style={{ padding: '7px 14px', fontSize: 12 }}
          >
            Call {property.owner_summary.contact_phone || DEFAULT_CONTACT_PHONE}
          </a>
          <button
            type="button"
            className="bhk-chip"
            onClick={handleOpenEnquiry}
          >
            Message
          </button>
        </div>
      </div>

      {showEnquiryForm && (
        <form onSubmit={handleSendEnquiry} className="bhk-card bhk-form">
          <h3 style={{ margin: 0, fontSize: 16 }}>Message owner &amp; request visit</h3>
          {enquiryError && <div className="bhk-alert bhk-alert-error">{enquiryError}</div>}
          <label className="bhk-field">
            <span className="bhk-label">Preferred visit date (optional)</span>
            <input
              type="date"
              className="bhk-input"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
            />
          </label>
          <label className="bhk-field">
            <span className="bhk-label">Message</span>
            <textarea
              className="bhk-prompt-box"
              style={{ minHeight: 80 }}
              value={enquiryMsg}
              onChange={(e) => setEnquiryMsg(e.target.value)}
              required
            />
          </label>
          <div className="bhk-inline-badges">
            <button type="submit" className="bhk-btn-primary" disabled={sendingEnquiry}>
              {sendingEnquiry ? 'Sending...' : 'Send & open chat'}
            </button>
            <button
              type="button"
              className="bhk-btn-outline"
              onClick={() => setShowEnquiryForm(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <button
        type="button"
        className="bhk-btn-primary"
        style={{ width: '100%', padding: '14px 24px' }}
        onClick={handleOpenEnquiry}
      >
        Schedule visit
      </button>

      {reportMsg && <div className="bhk-alert bhk-alert-success">{reportMsg}</div>}

      <div style={{ textAlign: 'center', fontSize: 12, color: 'var(--bhk-text-secondary)' }}>
        Last confirmed {confirmedDate} ·{' '}
        <button
          type="button"
          style={{ background: 'none', border: 'none', color: 'var(--bhk-text-primary)', cursor: 'pointer', fontWeight: 600 }}
          onClick={() => {
            if (!user) {
              navigate('/auth', { state: { from: `/flats/${property.id}` } });
              return;
            }
            setShowReportForm((v) => !v);
          }}
        >
          Report listing
        </button>
      </div>

      {showReportForm && (
        <form onSubmit={handleSubmitReport} className="bhk-card bhk-form">
          <label className="bhk-field">
            <span className="bhk-label">Why are you reporting this listing?</span>
            <input
              type="text"
              className="bhk-input"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="e.g. Already rented, misleading rent, or fake photos"
              required
              minLength={3}
            />
          </label>
          <button type="submit" className="bhk-btn-outline">
            Submit report
          </button>
        </form>
      )}

      {lightboxOpen && activeImage && (
        <div
          className="bhk-lightbox-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen photo viewer"
          onClick={() => {
            setLightboxOpen(false);
            setLightboxZoomed(false);
          }}
        >
          <div className="bhk-lightbox-topbar" onClick={(e) => e.stopPropagation()}>
            <span className="bhk-lightbox-counter">
              {activeImageIndex + 1} / {property.images.length} · {property.title}
            </span>
            <div className="bhk-lightbox-controls">
              <button
                type="button"
                className="bhk-lightbox-btn"
                aria-label={lightboxZoomed ? 'Reset zoom' : 'Zoom in photo'}
                onClick={() => setLightboxZoomed((prev) => !prev)}
              >
                {lightboxZoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
              </button>
              <button
                type="button"
                className="bhk-lightbox-btn"
                aria-label="Close full screen view"
                onClick={() => {
                  setLightboxOpen(false);
                  setLightboxZoomed(false);
                }}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="bhk-lightbox-stage" onClick={(e) => e.stopPropagation()}>
            {property.images.length > 1 && (
              <button
                type="button"
                className="bhk-lightbox-nav bhk-lightbox-prev"
                aria-label="Previous photo"
                onClick={() => {
                  setLightboxZoomed(false);
                  setActiveImageIndex(
                    (idx) => (idx - 1 + property.images.length) % property.images.length
                  );
                }}
              >
                <ChevronLeft size={24} />
              </button>
            )}

            <div className={`bhk-lightbox-img-wrap ${lightboxZoomed ? 'zoomed' : ''}`}>
              <img
                src={activeImage.image_url}
                alt={activeImage.caption || `${property.title} photo ${activeImageIndex + 1}`}
                className="bhk-lightbox-img"
                referrerPolicy="no-referrer"
                onClick={() => setLightboxZoomed((prev) => !prev)}
              />
            </div>

            {property.images.length > 1 && (
              <button
                type="button"
                className="bhk-lightbox-nav bhk-lightbox-next"
                aria-label="Next photo"
                onClick={() => {
                  setLightboxZoomed(false);
                  setActiveImageIndex((idx) => (idx + 1) % property.images.length);
                }}
              >
                <ChevronRight size={24} />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
