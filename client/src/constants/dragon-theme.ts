export const DragonColors = {
  background: '#101820',
  surface: '#1B2832',
  surfaceRaised: '#22333E',
  surfaceStrong: '#294B50',
  border: '#293943',
  borderStrong: '#344C4C',
  gold: '#F5A623',
  goldSoft: '#FFD58A',
  text: '#FFFFFF',
  textMuted: '#A8B6BB',
  textDim: '#82909A',
  success: '#68D391',
  successSurface: '#1E3A2F',
  successBorder: '#2F6B4F',
  danger: '#FFB4AB',
  dangerSurface: '#38272A',
  dangerBorder: '#6B3A3F',
  warning: '#FFD54F',
  info: '#7FD4FF',
  infoSurface: '#1E2F3F',
  infoBorder: '#2F557A',
  overlay: 'rgba(9, 14, 18, 0.72)',
} as const;

export type ElementVisual = {
  emoji: string;
  color: string;
};

export const ELEMENT_VISUALS: Record<string, ElementVisual> = {
  Fogo: { emoji: '🔥', color: '#F07839' },
  Água: { emoji: '💧', color: '#42A5F5' },
  Terra: { emoji: '🌿', color: '#8BC34A' },
  Elétrico: { emoji: '⚡', color: '#FFD54F' },
};

export const FALLBACK_ELEMENT_VISUAL: ElementVisual = { emoji: '🐉', color: '#D6B46A' };

export function getElementVisual(element: string | null | undefined): ElementVisual {
  const normalized = element?.trim();
  return (normalized && ELEMENT_VISUALS[normalized]) || FALLBACK_ELEMENT_VISUAL;
}

export const RARITY_COLORS: Record<string, string> = {
  Comum: '#A8B6BB',
  Raro: '#7FD4FF',
  Épico: '#C792EA',
  Lendário: '#FFD54F',
};

export function getRarityColor(rarity: string | null | undefined): string {
  const normalized = rarity?.trim();
  return (normalized && RARITY_COLORS[normalized]) || DragonColors.textMuted;
}
