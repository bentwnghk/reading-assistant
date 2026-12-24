/**
 * Error Surgery 3D — pure layout rules for the sentence hologram (no React /
 * Three.js imports so they can be unit-tested and shared with the scene).
 *
 * The sentence is one flat card per word. `fitSentence` picks the largest type
 * size at which the cards wrap into at most `maxLines` lines inside the width
 * and height of the hologram, so a long sentence shrinks rather than spilling
 * onto the patient. Widths are passed in em (multiples of the font size): the
 * scene measures each word once with a canvas, and this module stays DOM-free.
 */

export interface SentenceFitSpec {
  /** Type sizes to try, in world units, largest first. */
  fontSteps: readonly number[];
  /** Card height, as a multiple of the font size. */
  cardHEm: number;
  /** Horizontal padding inside a card, per side, in em. */
  padXEm: number;
  /** Gap between two cards on the same line, in em. */
  gapXEm: number;
  /** Gap between lines, in em. */
  gapYEm: number;
  /** Minimum card width in em — keeps "a" / "is" big enough to tap. */
  minWEm: number;
  /** Fraction of the visible hologram width the cards may span. */
  widthFrac: number;
  /** Lines allowed before the type shrinks. */
  maxLines: number;
}

/**
 * Landscape / desktop: the sentence is projected on the back wall behind the
 * surgical team, filling the clear band above the patient and below the
 * surgical lamp. Because the wall is farther from the camera, the type is
 * larger in world units than the old in-front-of-patient hologram, and the
 * dense steps let long sentences shrink into the shorter wall band without
 * spilling.
 */
export const SURGERY_WIDE: SentenceFitSpec = {
  fontSteps: [0.84, 0.78, 0.72, 0.66, 0.6, 0.56, 0.52, 0.48, 0.44, 0.4],
  cardHEm: 1.45,
  padXEm: 0.42,
  gapXEm: 0.22,
  gapYEm: 0.2,
  minWEm: 1.7,
  widthFrac: 0.94,
  maxLines: 3,
};

/** Portrait phones: smaller type, up to five lines on the same wall band. */
export const SURGERY_COMPACT: SentenceFitSpec = {
  fontSteps: [0.79, 0.72, 0.65, 0.6, 0.55, 0.5, 0.48, 0.44, 0.4, 0.36],
  cardHEm: 1.45,
  padXEm: 0.4,
  gapXEm: 0.22,
  gapYEm: 0.2,
  minWEm: 1.7,
  widthFrac: 0.94,
  maxLines: 5,
};

/** Below this aspect ratio (width / height) the hologram uses the portrait layout. */
export const SURGERY_COMPACT_BELOW_ASPECT = 1.25;

export function surgerySpecFor(aspect: number): SentenceFitSpec {
  return aspect < SURGERY_COMPACT_BELOW_ASPECT ? SURGERY_COMPACT : SURGERY_WIDE;
}

/** The sentence's words — the ONE split shared by the component, the 2D buttons and the 3D cards. */
export const splitSentenceTokens = (sentence: string): string[] => sentence.split(/\s+/).filter(Boolean);

export interface LaidOutCard {
  /** Index into the token list the layout was computed for. */
  index: number;
  /** Centre x (world units), the block centred on x = 0. */
  x: number;
  /** Top edge y (world units), measured DOWN from the block's top (0). */
  y: number;
  /** Card width (world units). */
  w: number;
  line: number;
}

export interface SentenceFit {
  /** Type size chosen (world units). */
  font: number;
  cards: LaidOutCard[];
  /** Token index ranges of each line. */
  lines: { start: number; end: number }[];
  /** Widest line and the whole block's height (world units). */
  width: number;
  height: number;
  cardH: number;
  /**
   * Per card: how far the word had to be shrunk to fit its card (1 = full
   * size). Below 1 only for a single word wider than a whole line.
   */
  textScale: number[];
}

/** Card width in em for each word: the word plus padding, never below the tap minimum, never above `maxWidthEm`. */
export function cardWidthsEm(textEm: readonly number[], spec: SentenceFitSpec, maxWidthEm = Infinity): number[] {
  const ceiling = Math.max(spec.minWEm, maxWidthEm);
  return textEm.map((w) => Math.min(Math.max(spec.minWEm, w + spec.padXEm * 2), ceiling));
}

/** Greedy word-wrap at one type size — the line breaks as [start, end] token index pairs. */
export function wrapCards(
  widthsEm: readonly number[],
  gapXEm: number,
  maxWidthEm: number,
): { start: number; end: number }[] {
  const lines: { start: number; end: number }[] = [];
  let start = 0;
  let used = 0;
  for (let i = 0; i < widthsEm.length; i++) {
    const w = widthsEm[i];
    if (i > start && used + gapXEm + w > maxWidthEm) {
      lines.push({ start, end: i - 1 });
      start = i;
      used = w;
    } else {
      used = i === start ? w : used + gapXEm + w;
    }
  }
  if (start < widthsEm.length) lines.push({ start, end: widthsEm.length - 1 });
  return lines;
}

export type SentenceFitResult = SentenceFit & { fits: boolean };

/** Lay the cards out at ONE type size (no shrink-to-fit). */
export function layoutAtFont(
  textEm: readonly number[],
  spec: SentenceFitSpec,
  font: number,
  visibleWidth: number,
  maxHeight: number,
): SentenceFitResult {
  const maxWidthEm = (visibleWidth * spec.widthFrac) / font;
  const widthsEm = cardWidthsEm(textEm, spec, maxWidthEm);
  const lines = wrapCards(widthsEm, spec.gapXEm, maxWidthEm);
  const lineHEm = spec.cardHEm + spec.gapYEm;
  const cards: LaidOutCard[] = [];
  const textScale: number[] = [];
  let widest = 0;
  lines.forEach((line, li) => {
    let lineWidth = 0;
    for (let i = line.start; i <= line.end; i++) lineWidth += widthsEm[i] + (i > line.start ? spec.gapXEm : 0);
    widest = Math.max(widest, lineWidth);
    let cursor = -lineWidth / 2;
    for (let i = line.start; i <= line.end; i++) {
      if (i > line.start) cursor += spec.gapXEm;
      const w = widthsEm[i];
      cards.push({ index: i, x: (cursor + w / 2) * font, y: li * lineHEm * font, w: w * font, line: li });
      textScale.push(Math.min(1, (w - spec.padXEm * 1.2) / Math.max(textEm[i], 0.01)));
      cursor += w;
    }
  });
  const cardH = spec.cardHEm * font;
  const height = lines.length > 0 ? (lines.length - 1) * lineHEm * font + cardH : 0;
  return {
    font,
    cards,
    lines,
    width: widest * font,
    height,
    cardH,
    textScale,
    fits: lines.length <= spec.maxLines && height <= maxHeight,
  };
}

/**
 * Largest type size at which the sentence fits `spec.maxLines` lines and
 * `maxHeight` world units inside `visibleWidth`. When nothing fits (a
 * very long sentence on a very small screen) the smallest type is used and
 * the block simply grows downward from where the scene anchors its top.
 */
export function fitSentence(
  textEm: readonly number[],
  spec: SentenceFitSpec,
  visibleWidth: number,
  maxHeight: number,
): SentenceFit {
  const steps = spec.fontSteps;
  const smallest = layoutAtFont(textEm, spec, steps[steps.length - 1], visibleWidth, maxHeight);
  for (const font of steps) {
    const fit = layoutAtFont(textEm, spec, font, visibleWidth, maxHeight);
    if (fit.fits) {
      const { fits: _fits, ...rest } = fit;
      return rest;
    }
  }
  const { fits: _fits, ...rest } = smallest;
  return rest;
}

/**
 * Where the keyboard scanner goes next. With no cursor yet it enters from
 * the side the player pressed; it wraps around the ends of the sentence.
 */
export function moveScanCursor(cursor: number | null, dir: -1 | 1, count: number): number | null {
  if (count <= 0) return null;
  if (cursor == null || cursor < 0 || cursor >= count) return dir > 0 ? 0 : count - 1;
  return (cursor + dir + count) % count;
}
