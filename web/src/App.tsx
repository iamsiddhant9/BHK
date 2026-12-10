import { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthPromptModal } from './components/AuthPromptModal';
import { BrandIntroOverlay } from './components/BrandIntroOverlay';
import { LAUNCH_NOTICE_STORAGE_KEY, LaunchNoticeModal } from './components/LaunchNoticeModal';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { ChatsPage } from './pages/ChatsPage';
import { FlatsPage } from './pages/FlatsPage';
import { HomePage } from './pages/HomePage';
import { MatchesPage } from './pages/MatchesPage';
import { OwnerPage } from './pages/OwnerPage';
import { ProfilePage } from './pages/ProfilePage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';

export function App() {
  const [introDone, setIntroDone] = useState<boolean>(() => {
    if (typeof sessionStorage === 'undefined') return true;
    return sessionStorage.getItem('bhk_intro_played') === '1';
  });
  const [launchNoticeDone, setLaunchNoticeDone] = useState<boolean>(() => {
    if (typeof sessionStorage === 'undefined') return true;
    return sessionStorage.getItem(LAUNCH_NOTICE_STORAGE_KEY) === '1';
  });

  const dismissLaunchNotice = () => {
    try {
      sessionStorage.setItem(LAUNCH_NOTICE_STORAGE_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
    setLaunchNoticeDone(true);
  };

  return (
    <AuthProvider>
      <BrowserRouter>
        {!introDone && <BrandIntroOverlay onFinish={() => setIntroDone(true)} />}
        <LaunchNoticeModal
          ready={introDone}
          visible={!launchNoticeDone}
          onDismiss={dismissLaunchNotice}
        />
        <AuthPromptModal ready={introDone && launchNoticeDone} />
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
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
