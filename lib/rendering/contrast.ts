/**
 * Contrast decisions for text over artwork (MASTER_PLAN §4): sample the text region, then find the
 * smallest overlay opacity that gives every sampled pixel except the most extreme 2% at least the
 * required contrast. If the template's maximum overlay is not enough, use the text-panel variant.
 * Pure and deterministic.
 */

export type Rgb = readonly [number, number, number];

export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Invalid colour ${hex}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2 relative luminance. */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Source-over compositing of an overlay colour at `alpha` (as the browser does in sRGB). */
export function blend(pixel: Rgb, overlay: Rgb, alpha: number): Rgb {
  return [
    Math.round(overlay[0] * alpha + pixel[0] * (1 - alpha)),
    Math.round(overlay[1] * alpha + pixel[1] * (1 - alpha)),
    Math.round(overlay[2] * alpha + pixel[2] * (1 - alpha)),
  ];
}

export interface ContrastDecision {
  variant: "overlay" | "panel";
  textColor: string;
  overlayColor: string;
  overlayOpacity: number;
  /** Contrast at the 2nd percentile of sampled pixels (conservative). */
  measuredContrast: number;
}

/** Contrast reached by `textColor` against at least 98% of pixels after the overlay. */
export function percentileContrast(pixels: readonly Rgb[], text: Rgb, overlay: Rgb, alpha: number): number {
  if (pixels.length === 0) return contrastRatio(text, overlay);
  const ratios = pixels.map((p) => contrastRatio(text, blend(p, overlay, alpha))).sort((a, b) => a - b);
  return ratios[Math.floor(ratios.length * 0.02)]!;
}

export function decideContrast(
  pixels: readonly Rgb[],
  palette: { ink: string; paper: string },
  limits: { maxOpacity: number; step: number; minContrast: number },
): ContrastDecision {
  const ink = parseHex(palette.ink);
  const paper = parseHex(palette.paper);
  const mean = pixels.length ? pixels.reduce((sum, p) => sum + luminance(p), 0) / pixels.length : 0;
  // Light text on dark art, dark text on light art; the overlay is the opposite colour.
  const lightText = mean < 0.4;
  const text = lightText ? paper : ink;
  const overlay = lightText ? ink : paper;
  const textColor = lightText ? palette.paper : palette.ink;
  const overlayColor = lightText ? palette.ink : palette.paper;

  const steps = Math.floor(limits.maxOpacity / limits.step + 1e-9);
  for (let i = 0; i <= steps; i += 1) {
    const alpha = Math.round(i * limits.step * 1000) / 1000;
    const measured = percentileContrast(pixels, text, overlay, alpha);
    if (measured >= limits.minContrast) {
      return {
        variant: "overlay",
        textColor,
        overlayColor,
        overlayOpacity: alpha,
        measuredContrast: round(measured),
      };
    }
  }
  // The panel is a solid paper box with ink text: contrast is the palette's own ratio.
  return {
    variant: "panel",
    textColor: palette.ink,
    overlayColor: palette.paper,
    overlayOpacity: 0,
    measuredContrast: round(contrastRatio(ink, paper)),
  };
}

const round = (n: number) => Math.round(n * 100) / 100;
