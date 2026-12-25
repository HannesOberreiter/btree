import type { TagEntityType } from '@/api/types';

/** Record types that a tag can apply to, in the order of the UI. */
export const TAG_ENTITY_TYPES: TagEntityType[] = [
  'apiary',
  'hive',
  'queen',
  'feed',
  'treatment',
  'checkup'
];

/**
 * Chip colours of a tag: the tag colour as background, and black or white
 * text, whichever has the higher contrast. Without a colour, the chip keeps
 * the default Quasar colours.
 */
export function tagChipStyle(color: string | null | undefined) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) {
    return {};
  }
  const channel = (index: number) =>
    Number.parseInt(color.slice(index, index + 2), 16) / 255;
  const [red, green, blue] = [channel(1), channel(3), channel(5)];
  // Relative luminance as in WCAG 2.
  const linear = (value: number) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  const luminance =
    0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  return {
    backgroundColor: color,
    color: luminance > 0.179 ? '#000000' : '#ffffff'
  };
}
