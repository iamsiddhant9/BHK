import {
  CheckCircle2,
  ExternalLink,
  MessageSquareHeart,
  PhoneCall,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURED_TESTIMONIALS } from '../data/testimonials';

type InfoKind = 'about' | 'reviews' | 'privacy' | 'terms';

interface CommunityReview {
  id: string;
  name: string;
  role: string;
  area: string;
  rating: number;
  text: string;
  createdAt: string;
}

const REVIEWS_STORAGE_KEY = 'findmeflats_community_reviews_v1';

function loadSavedReviews(): CommunityReview[] {
  try {
    const raw = localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function SiteInfoPage({ kind }: { kind: InfoKind }) {
  const [reviews, setReviews] = useState<CommunityReview[]>(loadSavedReviews);
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerRole, setReviewerRole] = useState('Student · Navi Mumbai');
  const [reviewerArea, setReviewerArea] = useState('Kharghar');
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewerName.trim() || reviewText.trim().length < 8) return;
    const next: CommunityReview = {
      id: `${Date.now()}`,
      name: reviewerName.trim().slice(0, 60),
      role: reviewerRole,
      area: reviewerArea,
      rating,
      text: reviewText.trim().slice(0, 500),
      createdAt: new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    };
    const updated = [next, ...reviews].slice(0, 20);
    setReviews(updated);
    try {
      localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota issues cleanly
    }
    setReviewerName('');
    setReviewText('');
    setSubmittedNotice(true);
  };

  if (kind === 'about') {
    return (
      <div className="bhk-info-page">
        <div className="bhk-info-hero-card">
          <span className="bhk-authentic-kicker">About Us · findmeflats.</span>
          <h1>
            Built with local understanding. Designed to make finding a home simpler, safer, and more
            transparent.
          </h1>
          <p className="bhk-info-lead">
            Finding a room or reliable flatmates near Kharghar, Nerul, Seawoods, Vashi, CBD Belapur,
            Sanpada, or Juinagar shouldn&apos;t require trusting blurry screenshots or surprise
            broker fees. Two Navi Mumbai college students, Niraj Patil and Siddhant Sonarkar,
            built findmeflats to share real room walkthrough videos, transparent per-person rent
            &amp; deposit splits, and gender-safe flatmate matches.
          </p>
          <div className="bhk-info-actions">
            <Link to="/flats" className="bhk-btn-primary">
              Browse Verified Flats
            </Link>
            <Link to="/reviews" className="bhk-btn-secondary">
              Share Reviews &amp; Feature Ideas
            </Link>
            <a href="tel:+919699201559" className="bhk-btn-secondary">
              <PhoneCall size={15} aria-hidden="true" />
              <span>Call +91 96992 01559</span>
            </a>
          </div>
        </div>

        <section className="bhk-info-grid" id="verification">
          <article className="bhk-info-card">
            <ShieldCheck size={20} className="bhk-how-icon" aria-hidden="true" />
            <h2>Manual Verification Before Badging</h2>
            <p>
              We are hands-on and growing step by step: new listings submitted by owners or
              existing tenants are reviewed manually before receiving a Verified badge. Real
              WhatsApp room photos and walkthrough videos always take priority over stock visuals.
            </p>
          </article>

          <article className="bhk-info-card" id="safety">
            <CheckCircle2 size={20} className="bhk-how-icon" aria-hidden="true" />
            <h2>Strict Gender Safety &amp; Cost Clarity</h2>
            <p>
              Female-only flats and PG seats display bold For-Females tags. In Flatmate Matching,
              female seekers exclusively see and match with verified female seekers. Every listing
              breaks down monthly share, deposit, and any shared brokerage upfront.
            </p>
          </article>
        </section>

        <article className="bhk-info-card">
          <h2>Building Openly With Early Users</h2>
          <p>
            Because we are actively building findmeflats while studying, every review, bug report,
            or flat lead directly helps us improve the platform. Have a vacancy to list or want to
            suggest something missing?{' '}
            <a href="tel:+919699201559">Call/WhatsApp +91 96992 01559</a> or post on our{' '}
            <Link to="/reviews">Reviews &amp; Feedback page</Link>.
          </p>
        </article>
      </div>
    );
  }

  if (kind === 'reviews') {
    return (
      <div className="bhk-info-page">
        <div className="bhk-info-hero-card">
          <span className="bhk-authentic-kicker">Reviews &amp; Visit Feedback</span>
          <h1>Share your flat-hunt or visit experience.</h1>
          <p className="bhk-info-lead">
            Visited a listed flat in Kharghar or Nerul, or matched with a flatmate on findmeflats?
            Leave honest feedback below or message us directly so we can keep listings accurate.
          </p>
          <div className="bhk-info-actions">
            <a
              href="https://wa.me/919699201559?text=Hi%20findmeflats%2C%20I%20wanted%20to%20share%20a%20review%20about%20my%20flat%20search%3A%20"
              target="_blank"
              rel="noreferrer"
              className="bhk-btn-secondary"
            >
              <MessageSquareHeart size={15} aria-hidden="true" />
              <span>Send Review on WhatsApp</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="bhk-reviews-layout">
          <form className="bhk-info-card bhk-review-form" onSubmit={handleReviewSubmit}>
            <h2>Write a Review</h2>
            {submittedNotice && (
              <div className="bhk-inline-success" role="status">
                Thanks for sharing your review! It is saved below on this browser.
              </div>
            )}

            <label className="bhk-field-label" htmlFor="review-name">
              Your name
            </label>
            <input
              id="review-name"
              type="text"
              className="bhk-input"
              placeholder="e.g. Ananya S."
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              required
            />

            <div className="bhk-review-row">
              <div>
                <label className="bhk-field-label" htmlFor="review-role">
                  Role
                </label>
                <select
                  id="review-role"
                  className="bhk-input"
                  value={reviewerRole}
                  onChange={(e) => setReviewerRole(e.target.value)}
                >
                  <option value="Student · Navi Mumbai">Student</option>
                  <option value="Working Professional">Working Professional</option>
                  <option value="Flat Owner / Lister">Flat Owner / Lister</option>
                </select>
              </div>
              <div>
                <label className="bhk-field-label" htmlFor="review-area">
                  Locality
                </label>
                <select
                  id="review-area"
                  className="bhk-input"
                  value={reviewerArea}
                  onChange={(e) => setReviewerArea(e.target.value)}
                >
                  <option value="Kharghar">Kharghar</option>
                  <option value="Nerul">Nerul</option>
                  <option value="Seawoods">Seawoods</option>
                  <option value="Vashi">Vashi</option>
                  <option value="CBD Belapur">CBD Belapur</option>
                  <option value="Sanpada">Sanpada</option>
                  <option value="Juinagar">Juinagar</option>
                </select>
              </div>
            </div>

            <div>
              <span className="bhk-field-label">Rating</span>
              <div className="bhk-star-picker" role="group" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`${value} star${value > 1 ? 's' : ''}`}
                    className={`bhk-star-btn ${value <= rating ? 'active' : ''}`}
                    onClick={() => setRating(value)}
                  >
                    <Star size={18} fill={value <= rating ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
            </div>

            <label className="bhk-field-label" htmlFor="review-text">
              Your feedback
            </label>
            <textarea
              id="review-text"
              className="bhk-input"
              rows={4}
              placeholder="Was the walkthrough video accurate? How was the flat visit or roommate match?"
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              minLength={8}
              required
            />

            <button type="submit" className="bhk-btn-primary">
              Post Review
            </button>
          </form>

          <div className="bhk-reviews-feed">
            {reviews.map((rev) => (
              <article key={rev.id} className="bhk-info-card">
                <div className="bhk-review-head">
                  <div>
                    <strong>{rev.name}</strong>
                    <span>
                      {rev.role} &bull; {rev.area}
                    </span>
                  </div>
                  <span className="bhk-review-stars" aria-label={`${rev.rating} out of 5 stars`}>
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                  </span>
                </div>
                <p>{rev.text}</p>
                <small className="bhk-review-date">{rev.createdAt}</small>
              </article>
            ))}

            {FEATURED_TESTIMONIALS.map((item) => (
              <article key={item.id} className="bhk-info-card">
                <div className="bhk-review-head">
                  <div>
                    <strong>{item.name}</strong>
                    <span>
                      {item.role} &bull; {item.area}
                    </span>
                  </div>
                  <span className="bhk-tag-warm">Verified User</span>
                </div>
                <p>“{item.quote}”</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (kind === 'privacy') {
    return (
      <div className="bhk-info-page">
        <div className="bhk-info-hero-card">
          <span className="bhk-authentic-kicker">Privacy Policy</span>
          <h1>How findmeflats handles your account, photos &amp; messages.</h1>
          <p className="bhk-info-lead">Last updated: December 2026</p>
        </div>
        <div className="bhk-info-grid">
          <article className="bhk-info-card">
            <h2>Account &amp; Profile Data</h2>
            <p>
              We store only the email, optional phone number, lifestyle habits, and preferences you
              choose to share for flatmate compatibility and enquiries. Passwords are salted and
              hashed; Google Sign-In uses verified ID tokens.
            </p>
          </article>
          <article className="bhk-info-card">
            <h2>Image EXIF &amp; Privacy Protection</h2>
            <p>
              Uploaded listing photos and profile avatars are automatically re-encoded and stripped
              of camera and GPS EXIF metadata before storage. Owner contact names are never exposed
              publicly on listing cards.
            </p>
          </article>
        </div>
      </div>
    );
  }

  return (
    <div className="bhk-info-page">
      <div className="bhk-info-hero-card">
        <span className="bhk-authentic-kicker">Terms of Use &amp; Safety</span>
        <h1>Guidelines for flat seekers, roommates &amp; listers.</h1>
        <p className="bhk-info-lead">Last updated: December 2026</p>
      </div>
      <div className="bhk-info-grid">
        <article className="bhk-info-card">
          <h2>Inspect Before Transferring Deposits</h2>
          <p>
            Always view the flat in person, verify society/owner documents, and confirm total
            monthly rent, security deposit, and brokerage directly on +91 96992 01559 before
            paying any booking or token money.
          </p>
        </article>
        <article className="bhk-info-card">
          <h2>Accurate Listings &amp; Respectful Conduct</h2>
          <p>
            Listers must provide authentic room media and transparent per-person costs. Harassment,
            spam, misleading pricing, or bypassing gender-preference rules results in immediate
            listing removal or account suspension.
          </p>
        </article>
      </div>
    </div>
  );
}
