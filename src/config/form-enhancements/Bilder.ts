// Auto-generated. Per-entity form-enhancements config for "Bilder".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["bild_kennung", {"row": ["aufnahmedatum", "ort"], "cols": "1fr 2fr"}, "beschreibung"],
  defaults: {
    'aufnahmedatum': { kind: 'today' },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
