import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { adminApi } from "../auth/client";
import {
  defaultPreferences,
  parsePreferences,
  storageKey,
  type Preferences,
} from "./preferences";

const PreferencesContext = createContext<{
  preferences: Preferences;
  update: Dispatch<SetStateAction<Preferences>>;
} | null>(null);

export function PreferencesProvider({
  children,
  userId,
}: {
  children: ReactNode;
  userId: string;
}) {
  const key = `${storageKey}.${userId}`;
  const [preferences, update] = useState(() => {
    try {
      return parsePreferences(localStorage.getItem(key));
    } catch {
      return defaultPreferences;
    }
  });
  const initial = useRef(preferences);
  const latest = useRef(preferences);
  const lastSaved = useRef(preferences);
  const saveQueue = useRef(Promise.resolve());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void adminApi<{ appearance: unknown }>("/account/preferences")
      .then((result) => {
        if (
          cancelled ||
          latest.current !== initial.current ||
          !result.appearance ||
          !Object.keys(result.appearance as object).length
        )
          return;
        const remote = parsePreferences(JSON.stringify(result.appearance));
        lastSaved.current = remote;
        update(remote);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    latest.current = preferences;
    try {
      localStorage.setItem(key, JSON.stringify(preferences));
    } catch {
      /* Keep preferences in memory. */
    }
    const media = matchMedia("(prefers-color-scheme: dark)");
    const root = document.documentElement;
    function applyTheme() {
      root.dataset.theme =
        preferences.theme === "system"
          ? media.matches
            ? "dark"
            : "light"
          : preferences.theme;
    }
    applyTheme();
    root.dataset.motion = preferences.motion;
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme);
  }, [key, preferences]);

  useEffect(() => {
    if (!hydrated || preferences === lastSaved.current) return;
    let cancelled = false;
    const timeout = setTimeout(() => {
      saveQueue.current = saveQueue.current.then(async () => {
        if (cancelled) return;
        try {
          await adminApi("/account/preferences", {
            method: "PUT",
            body: { appearance: preferences },
          });
          lastSaved.current = preferences;
        } catch {
          /* Local appearance remains available. */
        }
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [hydrated, preferences]);

  useEffect(
    () => () => {
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.motion;
    },
    [],
  );

  return (
    <PreferencesContext.Provider value={{ preferences, update }}>
      {children}
    </PreferencesContext.Provider>
  );
}
export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error("PreferencesProvider is required");
  return context;
}
