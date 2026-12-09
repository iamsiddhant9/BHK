import { Link, NavLink, Outlet } from 'react-router-dom';
import logoHorizontal from '../assets/logo-horizontal.png';
import { useAuth } from '../context/AuthContext';
import { usePageAnalytics } from '../hooks/usePageAnalytics';
import { AiAssistantWidget } from './AiAssistantWidget';

function TabIcon({ kind }: { kind: string }) {
  switch (kind) {
    case 'Home':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z" />
        </svg>
      );
    case 'Matches':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'Chats':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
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
  usePageAnalytics();

  const navItems = [
    { to: '/', label: 'Home' },
    { to: '/matches', label: 'Matches' },
    { to: '/chats', label: 'Chats' },
    ...(user?.role === 'owner' ? [{ to: '/owner', label: 'Owner' }] : []),
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin' }] : []),
    { to: user ? '/profile' : '/auth', label: user ? 'Profile' : 'Sign in' },
  ];

  return (
    <div className="bhk-app-shell">
      <header className="bhk-navbar">
        <div className="bhk-navbar-inner">
          <div className="bhk-brand-group">
            <Link to="/" className="bhk-brand-logo" aria-label="findmeflats home">
              <img src={logoHorizontal} alt="findmeflats." className="bhk-logo-img" />
            </Link>
            <span className="bhk-badge-pill">Navi Mumbai</span>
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
        <span>findmeflats. — Zero-Brokerage Flats &amp; Flatmates</span>
        <span>Nerul • Seawoods • Kharghar • CBD Belapur • Vashi • Sanpada • Juinagar</span>
      </footer>

      <AiAssistantWidget />

      <nav className="bhk-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => (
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
