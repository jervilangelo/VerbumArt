/**
 * Workspace poster branding options. Must match private.is_valid_branding() in
 * supabase/migrations. Fonts are bundled SIL OFL families; licensed font uploads arrive with the
 * Phase 5 renderer.
 */
export const FONT_OPTIONS = [
  { id: "source-serif-4", label: "Source Serif 4", kind: "serif" },
  { id: "source-sans-3", label: "Source Sans 3", kind: "sans" },
  { id: "eb-garamond", label: "EB Garamond", kind: "serif" },
  { id: "libre-baskerville", label: "Libre Baskerville", kind: "serif" },
  { id: "lora", label: "Lora", kind: "serif" },
  { id: "cormorant-garamond", label: "Cormorant Garamond", kind: "serif" },
] as const;

export type FontId = (typeof FONT_OPTIONS)[number]["id"];
export const FONT_IDS = FONT_OPTIONS.map((font) => font.id) as [FontId, ...FontId[]];

export const WATERMARK_POSITIONS = ["none", "bottom-right", "bottom-left", "top-right", "top-left"] as const;
export type WatermarkPosition = (typeof WATERMARK_POSITIONS)[number];

export const WATERMARK_LABELS: Record<WatermarkPosition, string> = {
  none: "No watermark",
  "bottom-right": "Bottom right",
  "bottom-left": "Bottom left",
  "top-right": "Top right",
  "top-left": "Top left",
};

export const LOGO_CONTENT_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type LogoContentType = (typeof LOGO_CONTENT_TYPES)[number];
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export const DEFAULT_BRANDING = {
  palette: { ink: "#201D18", paper: "#F3ECDD" },
  typography: { quote: "source-serif-4", attribution: "source-sans-3" },
  watermark: { position: "none" },
} as const;
