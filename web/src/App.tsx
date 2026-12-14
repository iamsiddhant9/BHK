import { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { usePageAnalytics } from './hooks/usePageAnalytics';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { ChatsPage } from './pages/ChatsPage';
import { FlatsPage } from './pages/FlatsPage';
import { HomePage } from './pages/HomePage';
import { MatchesPage } from './pages/MatchesPage';
import { OwnerPage } from './pages/OwnerPage';
import { ProfilePage } from './pages/ProfilePage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';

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
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--bhk-text-secondary)',
            fontSize: 14,
          }}
          role="status"
        >
          Loading findmeflats...
        </div>
      ) : (
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage introReady={introDone} />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/flats" element={<FlatsPage />} />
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
          </Route>
        </Routes>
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
