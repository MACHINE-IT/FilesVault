/**
 * Characters that never belong in a name: controls, line separators, direction overrides and invisible marks.
 * Zero-width joiner and non-joiner stay allowed: Hindi, Marathi and other scripts, and emoji, need them.
 */
export const HIDDEN_CHARACTERS = /[\p{Cc}\p{Zl}\p{Zp}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
