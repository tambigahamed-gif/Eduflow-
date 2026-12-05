/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';

type UserPreferencesValue = {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
};

const UserPreferencesContext = createContext<UserPreferencesValue | undefined>(undefined);
const THEME_KEY = 'eduschole:theme';
const SIDEBAR_KEY = 'eduschole:sidebar-collapsed';

function storedValue(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writeValue(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* Storage can be disabled; state remains usable for this session. */ }
}

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>(() => {
    const value = typeof window === 'undefined' ? null : storedValue(THEME_KEY);
    return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
  });
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() => typeof window !== 'undefined' && storedValue(SIDEBAR_KEY) === 'true');

  const setTheme = useCallback((value: ThemePreference) => {
    setThemeState(value);
    writeValue(THEME_KEY, value);
  }, []);
  const setSidebarCollapsed = useCallback((value: boolean) => {
    setSidebarCollapsedState(value);
    writeValue(SIDEBAR_KEY, String(value));
  }, []);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (media?.matches ? 'dark' : 'light') : theme;
    };
    applyTheme();
    if (theme !== 'system' || !media) return;
    media.addEventListener?.('change', applyTheme);
    return () => media.removeEventListener?.('change', applyTheme);
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme, sidebarCollapsed, setSidebarCollapsed }), [theme, setTheme, sidebarCollapsed, setSidebarCollapsed]);
  return <UserPreferencesContext.Provider value={value}>{children}</UserPreferencesContext.Provider>;
}

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (!context) throw new Error('useUserPreferences doit être utilisé dans UserPreferencesProvider.');
  return context;
}
