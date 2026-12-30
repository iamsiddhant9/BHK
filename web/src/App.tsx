import { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { usePageAnalytics } from './hooks/usePageAnalytics';
import { HomePage } from './pages/HomePage';

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const ChatsPage = lazy(() => import('./pages/ChatsPage').then((m) => ({ default: m.ChatsPage })));
const FlatsPage = lazy(() => import('./pages/FlatsPage').then((m) => ({ default: m.FlatsPage })));
const MatchesPage = lazy(() => import('./pages/MatchesPage').then((m) => ({ default: m.MatchesPage })));
const OwnerPage = lazy(() => import('./pages/OwnerPage').then((m) => ({ default: m.OwnerPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const PropertyDetailPage = lazy(() =>
  import('./pages/PropertyDetailPage').then((m) => ({ default: m.PropertyDetailPage }))
);
const SiteInfoPage = lazy(() =>
  import('./pages/SiteInfoPage').then((m) => ({ default: m.SiteInfoPage }))
);

function LoadingStage({ label, fullScreen = false }: { label: string; fullScreen?: boolean }) {
  return (
    <div
      className={`bhk-loading-stage ${fullScreen ? 'is-fullscreen' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="bhk-loading-orbit" aria-hidden="true">
        <span className="bhk-loading-ring bhk-loading-ring-a" />
        <span className="bhk-loading-ring bhk-loading-ring-b" />
        <span className="bhk-loading-core" />
      </div>
      <div className="bhk-loading-meta">
        <strong>findmeflats</strong>
        <span>{label}</span>
      </div>
      <div className="bhk-loading-bar" aria-hidden="true">
        <span />
      </div>
    </div>
  );
}

function RouteLoader() {
  return <LoadingStage label="Preparing page..." />;
}

function AppRoutes() {
  const { isLoading } = useAuth();
  usePageAnalytics();

  const [introDone, setIntroDone] = useState<boolean>(() => {
    if (typeof sessionStorage === 'undefined') return true;
    return sessionStorage.getItem('bhk_intro_played') === '1';
  });

  return (
    <>
      {!introDone && <BrandIntroOverlay onFinish={() => setIntroDone(true)} />}

      {isLoading ? (
        <LoadingStage label="Loading Navi Mumbai flats & flatmates..." fullScreen />
      ) : (
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage introReady={introDone} />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/flats" element={<FlatsPage />} />
              <Route path="/map" element={<FlatsPage initialViewMode="map" />} />
              <Route path="/flats/:id" element={<PropertyDetailPage />} />
              <Route
                path="/matches"
                element={
                  <ProtectedRoute allowedRoles={['seeker', 'admin']}>
                    <MatchesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/chats"
                element={
                  <ProtectedRoute>
                    <ChatsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner"
                element={
                  <ProtectedRoute allowedRoles={['owner', 'admin']}>
                    <OwnerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/add-listing"
                element={
                  <ProtectedRoute allowedRoles={['owner', 'admin']}>
                    <OwnerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route path="/about" element={<SiteInfoPage kind="about" />} />
              <Route path="/reviews" element={<SiteInfoPage kind="reviews" />} />
              <Route path="/privacy" element={<SiteInfoPage kind="privacy" />} />
              <Route path="/terms" element={<SiteInfoPage kind="terms" />} />
            </Route>
          </Routes>
        </Suspense>
      )}
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
