import { browser } from '#imports';
import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

export function useDevtoolsTheme(): Theme {
  const [theme] = useState<Theme>(
    browser?.devtools?.panels?.themeName === 'dark' ? 'dark' : 'light',
  );
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme]);
  return theme;
}
