import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import heroBedroom from '../assets/hero-bedroom.jpg';
import heroBuilding from '../assets/hero-building.jpg';
import heroLiving from '../assets/hero-living.jpg';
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

const QUICK_PICKS = [
  'Near my college',
  'Under ₹10,000',
  'Need a flatmate',
  'Ready to move',
  'Fully furnished',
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
      {/* Top Primary Actions + Focused Search */}
      <section className="bhk-hero-split">
        <div className="bhk-hero-left">
          <div className="bhk-eyebrow">NAVI MUMBAI • ZERO-BROKERAGE HOUSING</div>
          <h1 className="bhk-hero-display">
            Finding flats and flatmates, <em>ab baaye haath ka khel.</em>
          </h1>
          <p className="bhk-hero-lead">
            Verified zero-brokerage homes and lifestyle-matched flatmates across Navi Mumbai.
          </p>

          <div className="bhk-top-cta-row">
            <Link to="/flats" className="bhk-btn-primary bhk-top-cta-btn">
              Find a Flat →
            </Link>
            <Link to="/matches" className="bhk-btn-navy bhk-top-cta-btn">
              Find Flatmates →
            </Link>
          </div>

          <div className="bhk-card bhk-hero-search-card">
            <label htmlFor="ai-hunter-input" className="sr-only">
              Describe your flat and flatmate requirements
            </label>
            <textarea
              id="ai-hunter-input"
              className="bhk-prompt-box"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Describe your budget, preferred area, and flatmate needs..."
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
                Search with AI →
              </button>
            </div>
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

      {/* Navi Mumbai Neighbourhood Strip */}
      <section className="bhk-section-block">
        <div className="bhk-section-header">
          <div>
            <h2 className="bhk-section-title">Explore Navi Mumbai Neighbourhoods</h2>
            <p className="bhk-section-sub">Pick an area to view verified flats nearby</p>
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
    </div>
  );
}
