import Image from "next/image";

import { cn } from "@/lib/utils";

/** Horizontal lockup master: 735.31 × 184 units. */
const ASPECT = 735.31 / 184;

interface LogoProps {
  /** Rendered height in px. Brand minimum for the horizontal lockup is 120 px wide (≈30 px tall). */
  height?: number;
  /** Use "" when visible text beside the logo already names VerbumArt (brand guidelines §10). */
  alt?: string;
  className?: string;
  priority?: boolean;
}

/**
 * The primary horizontal lockup. Both theme variants are rendered and CSS shows the right one, so
 * the correct file appears before hydration and the mark never lands on a low-contrast background.
 */
export function Logo({ height = 32, alt = "VerbumArt", className, priority = false }: LogoProps) {
  const width = Math.round(height * ASPECT);
  const shared = { width, height, unoptimized: true, priority, draggable: false } as const;

  return (
    <span className={cn("inline-flex", className)} data-testid="brand-logo">
      <Image
        {...shared}
        src="/brand/verbumart-horizontal-light.svg"
        alt={alt}
        className="block dark:hidden"
      />
      <Image {...shared} src="/brand/verbumart-horizontal-dark.svg" alt={alt} className="hidden dark:block" />
    </span>
  );
}

/** Symbol-only mark for compact placements. Decorative by default. */
export function LogoSymbol({ size = 32, className }: { size?: number; className?: string }) {
  const shared = { width: size, height: size, unoptimized: true } as const;
  return (
    <span className={cn("inline-flex", className)} aria-hidden>
      <Image {...shared} alt="" src="/brand/verbumart-symbol-light.svg" className="block dark:hidden" />
      <Image {...shared} alt="" src="/brand/verbumart-symbol-dark.svg" className="hidden dark:block" />
    </span>
  );
}
