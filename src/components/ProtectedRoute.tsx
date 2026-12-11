import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';

export function ProtectedRoute({
  children,
  allowUnselectedLanguage = false,
}: {
  children: React.ReactNode;
  allowUnselectedLanguage?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 mx-auto rounded-full border-2 border-[#173F35]/20 border-t-[#173F35] animate-spin" />
          <p className="text-sm text-[#777B78]">Preparing your TravelTalk workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!user.preferredLanguage && !allowUnselectedLanguage) {
    return <Navigate to="/select-language" replace />;
  }

  if (user.preferredLanguage && allowUnselectedLanguage) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}
