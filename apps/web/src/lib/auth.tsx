import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "./api";
import type { AuthResponse, Doctor, RegisterRequest } from "./types";

type AuthContextValue = {
  doctor: Doctor | null;
  /** False until a stored token has been checked against the API. */
  ready: boolean;
  login: (email: string, password: string) => Promise<Doctor>;
  register: (request: RegisterRequest) => Promise<Doctor>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [ready, setReady] = useState(() => !tokenStore.get());

  const signOut = useCallback(() => {
    tokenStore.clear();
    setDoctor(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
  }, [signOut]);

  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    api<Doctor>("/me")
      .then((me) => !cancelled && setDoctor(me))
      .catch(() => !cancelled && tokenStore.clear())
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const accept = useCallback(({ token, doctor }: AuthResponse) => {
    tokenStore.set(token);
    setDoctor(doctor);
    return doctor;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      doctor,
      ready,
      login: (email, password) =>
        api<AuthResponse>("/auth/login", { method: "POST", json: { email, password } }).then(accept),
      register: (request) =>
        api<AuthResponse>("/auth/register", { method: "POST", json: request }).then(accept),
      logout: signOut,
    }),
    [doctor, ready, accept, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
