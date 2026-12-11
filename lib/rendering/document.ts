import type { TemplateSpec } from "./template";

/**
 * Builds the static poster document. Every piece of content is HTML-escaped and placed as text;
 * the document contains no scripts, no external URLs and no event handlers. Layout decisions
 * (font sizes, overlay) are applied later by the renderer through CSS variables only.
 */

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const CSS_COLOR = /^#[0-9A-Fa-f]{6}$/;

export interface PosterContent {
  /** Verified display text, line breaks preserved. */
  displayText: string;
  attribution: string;
  watermark: { text: string; position: "bottom-right" | "bottom-left" | "top-right" | "top-left" } | null;
  palette: { ink: string; paper: string };
  image: { dataUrl: string; width: number; height: number };
  crop: { x: number; y: number; size: number };
}

export const QUOTE_ALIAS = "va-quote";
export const ATTRIBUTION_ALIAS = "va-attribution";

export function buildPosterDocument(template: TemplateSpec, content: PosterContent, fontCss: string): string {
  if (!CSS_COLOR.test(content.palette.ink) || !CSS_COLOR.test(content.palette.paper)) {
    throw new Error("Palette colours must be #RRGGBB");
  }
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(content.image.dataUrl)) {
    throw new Error("Artwork must be embedded as a data URL");
  }
  const { width, height } = template.size;
  const scale = width / content.crop.size;
  const q = template.regions.quote;
  const a = template.regions.attribution;
  const tq = template.typography.quote;
  const ta = template.typography.attribution;
  const wm = content.watermark;
  const wmPos = wm
    ? `${wm.position.startsWith("top") ? "top" : "bottom"}:${template.watermark.marginPx}px;${wm.position.endsWith("left") ? "left" : "right"}:${template.watermark.marginPx}px;`
    : "";

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<style>
${fontCss}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:${content.palette.paper}}
body{-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;font-kerning:normal;font-variant-ligatures:common-ligatures}
#poster{position:relative;width:${width}px;height:${height}px;overflow:hidden;
  --text:${content.palette.ink};--overlay:${content.palette.ink};--overlay-opacity:0;--panel-opacity:0;
  --quote-size:${tq.startPx}px;--attribution-size:${ta.startPx}px}
#art{position:absolute;left:${-content.crop.x * scale}px;top:${-content.crop.y * scale}px;
  width:${content.image.width * scale}px;height:${content.image.height * scale}px;image-rendering:auto}
#overlay{position:absolute;inset:0;background:var(--overlay);opacity:var(--overlay-opacity)}
#panel{position:absolute;left:${q.x - 36}px;top:${q.y - 36}px;width:${q.width + 72}px;height:${a.y + a.height - q.y + 72}px;
  background:${content.palette.paper};opacity:var(--panel-opacity)}
.box{position:absolute;display:flex;flex-direction:column;justify-content:center;color:var(--text);
  overflow-wrap:normal;word-break:normal;hyphens:none;white-space:pre-line;text-wrap:balance}
#quote{left:${q.x}px;top:${q.y}px;width:${q.width}px;height:${q.height}px;font-family:'${QUOTE_ALIAS}';
  font-style:${tq.style};font-weight:${tq.weight};font-size:var(--quote-size);line-height:${tq.lineHeight};text-align:${tq.align}}
#attribution{left:${a.x}px;top:${a.y}px;width:${a.width}px;height:${a.height}px;font-family:'${ATTRIBUTION_ALIAS}';
  font-style:${ta.style};font-weight:${ta.weight};font-size:var(--attribution-size);line-height:${ta.lineHeight};text-align:${ta.align};
  justify-content:flex-start}
#quote span,#attribution span{display:block}
#watermark{position:absolute;${wmPos}font-family:'${ATTRIBUTION_ALIAS}';font-size:${template.watermark.sizePx}px;
  font-weight:400;color:var(--text);opacity:.85;white-space:nowrap}
</style></head>
<body><div id="poster">
<img id="art" alt="" src="${content.image.dataUrl}">
<div id="overlay"></div><div id="panel"></div>
<div id="quote" class="box"><span id="quote-text">${escapeHtml(content.displayText)}</span></div>
<div id="attribution" class="box"><span id="attribution-text">${escapeHtml(content.attribution)}</span></div>
${wm ? `<div id="watermark">${escapeHtml(wm.text)}</div>` : ""}
</div></body></html>`;
}
