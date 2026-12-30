import { Clock3, MapPin, MessageSquareHeart, PhoneCall, ShieldCheck, Star, User } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useAuth } from '../context/AuthContext';
import { AiAssistantWidget } from './AiAssistantWidget';

function TabIcon({ kind }: { kind: string }) {
  switch (kind) {
    case 'Home':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
        </svg>
      );
    case 'Map':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z" />
          <circle cx="12" cy="11" r="2.2" />
        </svg>
      );
    case 'Flats':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 21v-5h6v5" />
        </svg>
      );
    case 'Flatmates':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'Owner':
    case 'Admin':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 8h10M7 12h10M7 16h6" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
  }
}

export function Layout() {
  const { user } = useAuth();
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      return;
    }
    const el = document.getElementById(hash.slice(1));
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [pathname, hash]);

  const navItems = [
    { to: '/', label: 'Home' },
    { to: '/flats', label: 'Flats' },
    { to: '/matches', label: 'Flatmates' },
    { to: '/about', label: 'About Us' },
    ...(user?.role === 'owner' ? [{ to: '/owner', label: 'Owner' }] : []),
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin' }] : []),
    { to: user ? '/profile' : '/auth', label: user ? 'Profile' : 'Sign in' },
  ];

  const mobileNavItems = navItems.filter((item) => item.to !== '/about');
  const isHomeRoute = pathname === '/';

  return (
    <div className={`bhk-app-shell ${isHomeRoute ? 'bhk-home-shell' : ''}`}>
      <header className="bhk-navbar">
        <div className="bhk-navbar-inner">
          <div className="bhk-brand-group">
            <Link to="/" className="bhk-brand-logo" aria-label="findmeflats home">
              <img src={logoHorizontal} alt="findmeflats." className="bhk-logo-img" />
            </Link>
            <span className="bhk-badge-pill">Navi Mumbai</span>
          </div>

          <div className="bhk-nav-mobile-right">
            <Link to="/flats" className="bhk-nav-loc-indicator" aria-label="Browse Navi Mumbai flats">
              <MapPin size={13} strokeWidth={2} aria-hidden="true" />
              <span>Navi Mumbai</span>
            </Link>
            <Link
              to={user ? '/profile' : '/auth'}
              className="bhk-nav-profile-btn"
              aria-label={user ? 'Account profile' : 'Sign in'}
            >
              <User size={17} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>

          <nav className="bhk-nav-links" aria-label="Primary navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `bhk-nav-link ${isActive ? 'active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="bhk-main">
        <Outlet />
      </main>

      <footer className="bhk-footer">
        <div className="bhk-footer-inner">
          <div className="bhk-footer-grid">
            <div className="bhk-footer-brand">
              <Link to="/" className="bhk-footer-logo-link" aria-label="findmeflats home">
                <img src={logoHorizontal} alt="findmeflats." className="bhk-footer-logo-img" />
              </Link>
              <p className="bhk-footer-tagline">
                Built by Niraj Patil and Siddhant Sonarkar (2 Navi Mumbai college students) — real
                walkthrough videos, transparent per-person rent splits, and gender-safe flatmate
                matching.
              </p>
              <div className="bhk-footer-contact-stack">
                <a href="tel:+919699201559" className="bhk-footer-contact-pill">
                  <PhoneCall size={14} aria-hidden="true" />
                  <span>+91 96992 01559</span>
                </a>
                <span className="bhk-footer-meta-line">
                  <Clock3 size={14} aria-hidden="true" />
                  <span>Visits &amp; Support: Daily 9 AM – 9 PM IST</span>
                </span>
                <span className="bhk-footer-meta-line">
                  <MapPin size={14} aria-hidden="true" />
                  <span>Sector 3 Kharghar &amp; Palm Beach Belt, Navi Mumbai</span>
                </span>
              </div>
            </div>

            <div className="bhk-footer-col">
              <h3>Explore</h3>
              <ul>
                <li>
                  <Link to="/flats">All Flats &amp; Rooms</Link>
                </li>
                <li>
                  <Link to="/flats?preferred_gender=female">For-Females Homes</Link>
                </li>
                <li>
                  <Link to="/flats?bhk_type=pg">PGs &amp; Shared Beds</Link>
                </li>
                <li>
                  <Link to="/matches">Find Flatmates</Link>
                </li>
                <li>
                  <Link to="/chats">Chats &amp; Groups</Link>
                </li>
                <li>
                  <Link to={user?.role === 'owner' || user?.role === 'admin' ? '/owner' : '/auth'}>
                    List a Flat or Vacancy
                  </Link>
                </li>
              </ul>
            </div>

            <div className="bhk-footer-col">
              <h3>Navi Mumbai Nodes</h3>
              <ul>
                <li>
                  <Link to="/flats?locality=kharghar">Kharghar · BV &amp; NIFT</Link>
                </li>
                <li>
                  <Link to="/flats?locality=nerul">Nerul · D.Y. Patil &amp; Terna</Link>
                </li>
                <li>
                  <Link to="/flats?locality=seawoods">Seawoods · Grand Central</Link>
                </li>
                <li>
                  <Link to="/flats?locality=vashi">Vashi · Plaza &amp; Station</Link>
                </li>
                <li>
                  <Link to="/flats?locality=cbd-belapur">CBD Belapur</Link>
                </li>
                <li>
                  <Link to="/flats?locality=sanpada">Sanpada</Link> &amp;{' '}
                  <Link to="/flats?locality=juinagar">Juinagar</Link>
                </li>
              </ul>
            </div>

            <div className="bhk-footer-col">
              <h3>About, Reviews &amp; Info</h3>
              <ul>
                <li>
                  <Link to="/about">About findmeflats</Link>
                </li>
                <li>
                  <Link to="/reviews">Reviews &amp; Visit Feedback</Link>
                </li>
                <li>
                  <Link to="/about#verification">How Verification Works</Link>
                </li>
                <li>
                  <Link to="/privacy">Privacy Policy</Link>
                </li>
                <li>
                  <Link to="/terms">Terms &amp; Tenant Safety</Link>
                </li>
              </ul>

              <Link to="/reviews" className="bhk-footer-review-card">
                <div className="bhk-footer-review-stars" aria-hidden="true">
                  <Star size={13} fill="currentColor" />
                  <Star size={13} fill="currentColor" />
                  <Star size={13} fill="currentColor" />
                  <Star size={13} fill="currentColor" />
                  <Star size={13} fill="currentColor" />
                </div>
                <strong>Visited a flat or found a room?</strong>
                <span>
                  <MessageSquareHeart size={13} aria-hidden="true" />
                  Share a review or visit note &rarr;
                </span>
              </Link>

              <div className="bhk-footer-trust-note">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>Manual photo, video &amp; occupancy checks before listings go verified.</span>
              </div>
            </div>
          </div>

          <div className="bhk-footer-bottom">
            <span>&copy; {new Date().getFullYear()} findmeflats. All rights reserved.</span>
            <div className="bhk-footer-bottom-links">
              <Link to="/about">About</Link>
              <Link to="/reviews">Reviews</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
            </div>
            <span>
              Harbour Line: Vashi &bull; Sanpada &bull; Juinagar &bull; Nerul &bull; Seawoods &bull;
              CBD Belapur &bull; Kharghar
            </span>
          </div>
        </div>
      </footer>

      <AiAssistantWidget />

      <nav className="bhk-bottom-nav" aria-label="Mobile navigation">
        {mobileNavItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `bhk-bottom-nav-item ${isActive ? 'active' : ''}`}
          >
            <TabIcon kind={item.label} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
