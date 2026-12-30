import type { Prisma } from '@finnit/database';
import { MAX_ALIAS_NAME_LENGTH } from '../categorization/dto/merchant-alias.dto';
import { MAX_SHOT_MERCHANT_LENGTH } from './dto/screenshot.dto';
import type { ShotReviewField } from './screenshot-rules';

/** The scheduled payment a line pays (a real occurrence id). */
export interface LinePays {
  id: string;
  /** Proposed by the app, not picked by the user. */
  suggested: boolean;
}

/**
 * What a line keeps in `ImportedTransaction.raw`: what to check, its place
 * in the screenshot, and what the review adds to the movement it creates
 * (notes, the payment it pays).
 */
export interface LineRaw {
  review: ShotReviewField[];
  index: number;
  notes?: string | null;
  /**
   * The name the user gave it, when it isn't the bank's: saved as the
   * movement's `aliasName`. `merchant` keeps what the screenshot says.
   */
  name?: string | null;
  /** The user picked the category (also "none"): it isn't suggested again. */
  categoryChosen?: boolean;
  /** The bank's text couldn't be read: `merchant` is what the user typed. */
  merchantTyped?: boolean;
  /**
   * undefined: never set (the app may propose one); null: none, chosen by
   * the user (a proposal undone is not proposed again).
   */
  pays?: LinePays | null;
  /** After saving: why linking the payment failed (the movement was saved). */
  payFailed?: 'needsReceiver' | 'failed' | null;
}

export function lineRawOf(raw: Prisma.JsonValue | null): LineRaw {
  const value = (raw ?? {}) as Partial<LineRaw>;
  return { ...value, review: value.review ?? [], index: value.index ?? 0 };
}

/** The name a line shows: the user's, else the bank's. */
export const lineNameOf = (line: {
  merchant: string | null;
  raw: Prisma.JsonValue | null;
}): string | null => lineRawOf(line.raw).name ?? line.merchant;

/**
 * What renaming a line changes. The bank's text stays as it was read (it is
 * how the applied charge and other screenshots recognize the movement) and
 * the user's name goes apart; clearing the name, or typing the bank's,
 * brings it back. With no text read, the typed one takes its place.
 */
export function renameLine(
  line: { merchant: string | null; raw: Prisma.JsonValue | null },
  typed: string,
): { merchant?: string | null; raw: Pick<LineRaw, 'name' | 'merchantTyped'> } {
  const name = typed.trim();
  if (!line.merchant || lineRawOf(line.raw).merchantTyped) {
    return {
      merchant: name.slice(0, MAX_SHOT_MERCHANT_LENGTH) || null,
      raw: { name: null, merchantTyped: true },
    };
  }
  return {
    raw: {
      name:
        name && name !== line.merchant
          ? name.slice(0, MAX_ALIAS_NAME_LENGTH)
          : null,
    },
  };
}

/** The app may (re)propose a payment for this line. */
export const mayPropose = (raw: LineRaw) =>
  raw.pays === undefined || raw.pays?.suggested === true;
