import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, setUnauthorizedHandler, tokenStore } from "./api";
import type { AuthResponse, Doctor, RegisterRequest } from "./types";

type AuthContextValue = {
  doctor: Doctor | null;
  /** False until a stored token has been checked against the API. */
  ready: boolean;
  /** The stored token could not be checked (network or server error); it is kept for a retry. */
  sessionError: boolean;
  retrySession: () => void;
  login: (email: string, password: string) => Promise<Doctor>;
  register: (request: RegisterRequest) => Promise<Doctor>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [ready, setReady] = useState(() => !tokenStore.get());
  const [sessionError, setSessionError] = useState(false);

  const signOut = useCallback(() => {
    tokenStore.clear();
    setDoctor(null);
    setSessionError(false);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
  }, [signOut]);

  const loadSession = useCallback(() => {
    setReady(false);
    setSessionError(false);
    api<Doctor>("/me")
      .then(setDoctor)
      // api() has already cleared the token on a 401; anything else may be transient, so keep it.
      .catch((error) => setSessionError(!(error instanceof ApiError && error.status === 401)))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (tokenStore.get()) loadSession();
  }, [loadSession]);

  const accept = useCallback(({ token, doctor }: AuthResponse) => {
    tokenStore.set(token);
    setDoctor(doctor);
    setSessionError(false);
    return doctor;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      doctor,
      ready,
      sessionError,
      retrySession: loadSession,
      login: (email, password) =>
        api<AuthResponse>("/auth/login", { method: "POST", json: { email, password } }).then(accept),
      register: (request) =>
        api<AuthResponse>("/auth/register", { method: "POST", json: request }).then(accept),
      logout: signOut,
    }),
    [doctor, ready, sessionError, loadSession, accept, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
