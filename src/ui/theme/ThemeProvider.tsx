import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { dark, light, skyPalettes, type Palette, type SkyPhase } from './palettes';
import { tokens, type Tokens } from './tokens';
import { type, type TypeScale } from './typography';

export type Appearance = 'auto' | 'light' | 'dark';

export type Theme = { palette: Palette; tokens: Tokens; type: TypeScale };

export function resolvePalette(appearance: Appearance, skyPhase: SkyPhase): Palette {
  if (appearance === 'light') return light;
  if (appearance === 'dark') return dark;
  return skyPalettes[skyPhase];
}

const ThemeContext = createContext<Theme | null>(null);

type Props = {
  appearance: Appearance;
  skyPhase: SkyPhase;
  systemScheme?: 'light' | 'dark' | null;
  children?: ReactNode;
};

export function ThemeProvider({ appearance, skyPhase, children }: Props) {
  const palette = resolvePalette(appearance, skyPhase);
  const value = useMemo<Theme>(() => ({ palette, tokens, type }), [palette]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}
