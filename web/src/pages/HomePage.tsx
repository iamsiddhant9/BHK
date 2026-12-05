import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroBedroom from '../assets/hero-bedroom.jpg';
import heroBuilding from '../assets/hero-building.jpg';
import heroLiving from '../assets/hero-living.jpg';
import {
  fetchProperties,
  formatBhkLabel,
  formatINR,
  type PropertyItem,
} from '../api/properties';

const QUICK_PICKS = [
  'Near my college',
  'Under ₹10,000',
  'Need a flatmate',
  'Ready to move',
  'Fully furnished',
];

const NEIGHBOURHOODS = [
  { slug: 'nerul', name: 'Nerul', hint: 'Terna & D.Y. Patil' },
  { slug: 'seawoods', name: 'Seawoods', hint: 'Grand Central & Lake' },
  { slug: 'kharghar', name: 'Kharghar', hint: 'Metro & NIFT' },
  { slug: 'cbd-belapur', name: 'CBD Belapur', hint: 'Station & Tech Park' },
  { slug: 'vashi', name: 'Vashi', hint: 'Plaza & Harbour Line' },
  { slug: 'sanpada', name: 'Sanpada', hint: 'Palm Beach Road' },
  { slug: 'juinagar', name: 'Juinagar', hint: 'Quiet Sectors' },
];

const PILLARS = [
  {
    num: '01',
    title: 'Verified Direct Owners',
    body: 'Every verified home passes owner and address checks with 14-day freshness confirmations so listings stay active and real.',
  },
  {
    num: '02',
    title: '14-Point Flatmate Fit',
    body: 'Deterministic compatibility scoring across sleep timing, cleanliness, diet, smoking, and budget before you even message.',
  },
  {
    num: '03',
    title: 'All-In Monthly Clarity',
    body: 'See rent share, society maintenance, utilities, deposit, and zero-brokerage move-in totals per person upfront.',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState(
    'I need a 2BHK in Nerul or Seawoods, budget ₹10,000 per person, near Terna College. I need one compatible flatmate.'
  );
  const [featuredFlats, setFeaturedFlats] = useState<PropertyItem[]>([]);

  useEffect(() => {
    fetchProperties({ ordering: 'recently_confirmed' })
      .then((res) => setFeaturedFlats(res.results.slice(0, 3)))
      .catch(() => {});
  }, []);

  const appendQuickPick = (pick: string) => {
    if (!query.toLowerCase().includes(pick.toLowerCase())) {
      setQuery((prev) => `${prev.trim()} ${pick}.`.trim());
    }
  };

  return (
    <div className="bhk-landing">
      {/* Above-the-fold Asymmetric Split Hero */}
      <section className="bhk-hero-split">
        <div className="bhk-hero-left">
          <div className="bhk-eyebrow">NAVI MUMBAI • ZERO-BROKERAGE HOUSING</div>
          <h1 className="bhk-hero-display">Tell us what you&apos;re looking for.</h1>
          <p className="bhk-hero-lead">
            Finding flats and compatible flatmates, <em>ab baaye haath ka khel</em>. Describe your
            budget, college or commute, and flatmate preferences in plain words.
          </p>

          <div className="bhk-card bhk-hero-search-card">
            <div className="bhk-ai-card-banner">
              <span className="bhk-ai-spark-pill">✨ BHK AI Assistant</span>
              <span className="bhk-ai-banner-hint">
                Not sure where to start? Ask AI to pick the best flats &amp; flatmates for you.
              </span>
            </div>
            <label htmlFor="ai-hunter-input" className="sr-only">
              Chat with BHK AI to describe your flat and flatmate requirements
            </label>
            <textarea
              id="ai-hunter-input"
              className="bhk-prompt-box"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask BHK AI: e.g. 2BHK near DY Patil under ₹10k + compatible flatmate..."
            />

            <div className="bhk-chips-row">
              {QUICK_PICKS.map((pick) => (
                <button
                  key={pick}
                  type="button"
                  className="bhk-chip"
                  onClick={() => appendQuickPick(pick)}
                >
                  + {pick}
                </button>
              ))}
            </div>

            <div className="bhk-hero-actions">
              <button
                type="button"
                className="bhk-btn-primary bhk-hero-cta"
                onClick={() => navigate(`/flats?ai=1&q=${encodeURIComponent(query.trim())}`)}
              >
                Ask BHK AI — Find best match →
              </button>
              <Link to="/flats" className="bhk-btn-outline">
                Browse all listings
              </Link>
            </div>
          </div>

          <div className="bhk-trust-strip">
            <span>✓ Owner &amp; address verified</span>
            <span>•</span>
            <span>₹0 brokerage listings</span>
            <span>•</span>
            <span>14-dimension lifestyle match</span>
          </div>
        </div>

        {/* Right Architectural Editorial Bento */}
        <div className="bhk-hero-bento" aria-label="Curated Navi Mumbai homes preview">
          <Link to="/flats" className="bhk-bento-main">
            <img
              src={heroLiving}
              alt="Sunlit 2BHK living room in Sector 15 Nerul"
              className="bhk-bento-main-img"
            />
            <div className="bhk-bento-overlay">
              <span className="bhk-status-pill bhk-status-ok">✓ Verified Home</span>
              <div className="bhk-bento-caption-row">
                <div>
                  <strong>Palm Grove 2BHK • Nerul</strong>
                  <span>0.7 km from Terna College &amp; Station</span>
                </div>
                <div className="bhk-bento-price">
                  <strong>₹10,000</strong>
                  <span>/person</span>
                </div>
              </div>
            </div>
          </Link>

          <div className="bhk-bento-subgrid">
            <Link to="/flats?bhk_type=2bhk" className="bhk-bento-tile">
              <img
                src={heroBedroom}
                alt="Furnished study bedroom with bright daylight"
                className="bhk-bento-tile-img"
              />
              <div className="bhk-bento-tile-body">
                <strong>Move-in Ready Rooms</strong>
                <span>Wi-Fi, desks &amp; AC included</span>
              </div>
            </Link>

            <Link to="/matches" className="bhk-bento-match-card">
              <img
                src={heroBuilding}
                alt="Navi Mumbai apartment society exterior"
                className="bhk-bento-mini-thumb"
              />
              <div className="bhk-bento-match-meta">
                <span className="bhk-bento-score">91% Match</span>
                <strong>Find Your Flatmate</strong>
                <span className="bhk-bento-sub">Sleep, cleanliness &amp; kitchen fit →</span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Dual Primary Shortcuts */}
      <section className="bhk-shortcut-grid" aria-label="Quick actions">
        <Link to="/flats" className="bhk-shortcut-card bhk-hover-lift">
          <div>
            <h2 className="bhk-shortcut-title">Find a Verified Flat</h2>
            <p className="bhk-shortcut-desc">
              Filter by Navi Mumbai sector, BHK, furnishing, and all-in monthly cost
            </p>
          </div>
          <span className="bhk-shortcut-arrow" aria-hidden="true">
            →
          </span>
        </Link>

        <Link to="/matches" className="bhk-shortcut-card bhk-hover-lift">
          <div>
            <h2 className="bhk-shortcut-title">Discover Compatible Flatmates</h2>
            <p className="bhk-shortcut-desc">
              Match with verified students and professionals and form shared groups
            </p>
          </div>
          <span className="bhk-shortcut-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      </section>

      {/* Navi Mumbai Neighbourhood Strip */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai Neighbourhoods</h2>
            <p className="bhk-section-sub">Harbour Line nodes and student hubs</p>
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
              <strong>{loc.name}</strong>
              <span>{loc.hint}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Live Featured Verified Properties */}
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

      {/* Three-Pillar Value Architecture */}
      <section className="bhk-section-block">
        <div className="bhk-pillars-grid">
          {PILLARS.map((pillar) => (
            <div key={pillar.num} className="bhk-pillar-card">
              <span className="bhk-pillar-num">{pillar.num}</span>
              <h3 className="bhk-pillar-title">{pillar.title}</h3>
              <p className="bhk-pillar-body">{pillar.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
