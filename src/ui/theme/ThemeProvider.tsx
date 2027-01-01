import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { dark, light, purdue, skyPalettes, type Palette, type SkyPhase } from './palettes';
import { tokens, type Tokens } from './tokens';
import { typeFor, type TextSize, type TypeScale } from './typography';

export type Appearance = 'auto' | 'light' | 'dark' | 'purdue';

export type Theme = { palette: Palette; tokens: Tokens; type: TypeScale };

function resolvePalette(appearance: Appearance, skyPhase: SkyPhase): Palette {
  if (appearance === 'light') return light;
  if (appearance === 'dark') return dark;
  if (appearance === 'purdue') return purdue;
  return skyPalettes[skyPhase];
}

const ThemeContext = createContext<Theme | null>(null);

type Props = {
  appearance: Appearance;
  skyPhase: SkyPhase;
  systemScheme?: 'light' | 'dark' | null;
  textSize?: TextSize;
  children?: ReactNode;
};

export function ThemeProvider({ appearance, skyPhase, textSize = 'normal', children }: Props) {
  const palette = resolvePalette(appearance, skyPhase);
  const value = useMemo<Theme>(
    () => ({ palette, tokens, type: typeFor(textSize) }),
    [palette, textSize],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}
