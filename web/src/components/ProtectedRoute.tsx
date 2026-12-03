import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="bhk-card" role="status">
        <p style={{ margin: 0, color: 'var(--bhk-text-secondary)' }}>Loading your account...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="bhk-card">
        <h2 style={{ marginTop: 0 }}>Access restricted</h2>
        <p style={{ color: 'var(--bhk-text-secondary)', marginBottom: 0 }}>
          Your account role ({user.role}) does not have permission to view this page.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
