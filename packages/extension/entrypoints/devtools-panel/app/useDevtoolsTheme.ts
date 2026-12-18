import { browser } from '#imports';
import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

export function useDevtoolsTheme(): Theme {
  const [theme, setTheme] = useState<Theme>(() => toTheme(browser?.devtools?.panels?.themeName));

  useEffect(() => {
    const panels = browser?.devtools?.panels;
    if (!panels?.setThemeChangeHandler) {
      return;
    }

    panels.setThemeChangeHandler((newTheme) => {
      setTheme(toTheme(newTheme));
    });

    return () => {
      panels.setThemeChangeHandler();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
  }, [theme]);

  return theme;
}

function toTheme(themeName: string | undefined): Theme {
  return themeName === 'dark' ? 'dark' : 'light';
}
