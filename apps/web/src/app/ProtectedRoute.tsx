import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export function ProtectedRoute() {
  const { doctor, ready, sessionError, retrySession, logout } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
        <Logo wordmark={false} size={40} className="animate-pulse" />
      </div>
    );
  }
  if (!doctor && sessionError) {
    return (
      <div role="alert" className="grid min-h-screen place-items-center px-6">
        <div className="max-w-sm text-center">
          <Logo wordmark={false} size={40} />
          <h1 className="mt-6 font-display text-2xl font-medium">Could not reach CareVoice</h1>
          <p className="mt-2 text-[15px] text-muted">You are still signed in. Check your connection and try again.</p>
          <div className="mt-6 flex justify-center gap-2">
            <Button variant="secondary" onClick={logout}>
              Sign out
            </Button>
            <Button onClick={retrySession}>Try again</Button>
          </div>
        </div>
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
