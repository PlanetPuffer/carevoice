import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/lib/auth";

export function ProtectedRoute() {
  const { doctor, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
        <Logo wordmark={false} size={40} className="animate-pulse" />
      </div>
    );
  }
  if (!doctor) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

export function GuestOnly() {
  const { doctor, ready } = useAuth();
  if (!ready) return null;
  if (doctor) return <Navigate to="/" replace />;
  return <Outlet />;
}
