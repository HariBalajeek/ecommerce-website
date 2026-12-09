import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import type { AuthUser } from "@ecommerce/types";
import {
  ContentCard,
  ErrorState,
  LoadingState,
  PageContainer,
} from "@ecommerce/ui/components/page";
import { PreferencesProvider } from "../state/preferences-provider";
import { refreshIdentity, restoreSession, subscribe } from "./client";

type SessionState = {
  user: AuthUser | null;
  loading: boolean;
  reason?: string;
};
const context = createContext<SessionState>({ user: null, loading: true });
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({
    user: null,
    loading: true,
  });
  useEffect(() => {
    const unsubscribe = subscribe((user, reason) =>
      setSession({ user, loading: false, reason }),
    );
    void restoreSession();
    function refreshOnFocus() {
      void refreshIdentity();
    }
    window.addEventListener("focus", refreshOnFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshOnFocus();
    }, 60_000);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", refreshOnFocus);
      window.clearInterval(timer);
    };
  }, []);
  return <context.Provider value={session}>{children}</context.Provider>;
}
export const useAuth = () => useContext(context);
export function useCan(...permissions: string[]) {
  const { user } = useAuth();
  return Boolean(
    user?.status === "active" &&
    permissions.every((permission) => user.permissions.includes(permission)),
  );
}

export function SignedIn() {
  const { user, loading, reason } = useAuth();
  const location = useLocation();
  if (loading)
    return (
      <PageContainer>
        <LoadingState label="Checking your session…" />
      </PageContainer>
    );
  if (!user)
    return (
      <Navigate
        replace
        to="/login"
        state={{ next: location.pathname, reason }}
      />
    );
  return (
    <PreferencesProvider key={user.id} userId={user.id}>
      <Outlet />
    </PreferencesProvider>
  );
}
export function Require({
  permissions,
  children,
}: {
  permissions: readonly string[];
  children: ReactNode;
}) {
  const allowed = useCan(...permissions);
  return allowed ? (
    children
  ) : (
    <PageContainer>
      <ContentCard>
        <ErrorState
          title="Access denied"
          description="Your account does not have access to this page. Contact a workspace administrator if you need access."
        />
      </ContentCard>
    </PageContainer>
  );
}
