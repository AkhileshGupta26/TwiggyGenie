import type { DietType, DishRow, RestaurantRow, UserProfile, VegType } from '../types.js';

/**
 * Canonical allergen normalizer so user inputs like "peanuts", "tree nuts",
 * "prawns", "milk", "soya" match dataset labels cleanly.
 */
const ALLERGEN_SYNONYMS: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  tree_nut: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
  nuts: 'tree_nut',
  nut: 'tree_nut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  cheese: 'dairy',
  butter: 'dairy',
  ghee: 'dairy',
  paneer: 'dairy',
  gluten: 'gluten',
  wheat: 'gluten',
  soy: 'soy',
  soya: 'soy',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  seafood: 'shellfish',
  egg: 'egg',
  eggs: 'egg',
};

export function normalizeAllergen(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/[-_]+/g, ' ');
  return ALLERGEN_SYNONYMS[key] || raw.trim().toLowerCase().replace(/\s+/g, '_');
}

export function normalizeAllergens(list: string[] | undefined | null): string[] {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(normalizeAllergen).filter(Boolean))];
}

export function normalizeDiet(raw?: string | null): DietType {
  const val = (raw || 'veg').trim().toLowerCase();
  if (val === 'jain') return 'jain';
  if (val === 'eggetarian' || val === 'egg') return 'eggetarian';
  if (val === 'nonveg' || val === 'non-veg' || val === 'non_veg') return 'nonveg';
  return 'veg';
}

export function parseAllergensJson(raw: string | string[]): string[] {
  if (Array.isArray(raw)) return normalizeAllergens(raw);
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeAllergens(parsed) : [];
  } catch {
    return [];
  }
}

export interface GuardrailCheckResult {
  allowed: boolean;
  code?: 'ALLERGEN_VIOLATION' | 'DIET_VIOLATION' | 'RESTAURANT_CLOSED';
  reasons: string[];
  conflicting_allergens: string[];
}

export function isDishAllowedForDiet(diet: DietType, vegType: VegType, jainFriendly: boolean): boolean {
  switch (diet) {
    case 'jain':
      return vegType === 'veg' && jainFriendly;
    case 'veg':
      return vegType === 'veg';
    case 'eggetarian':
      return vegType === 'veg' || vegType === 'egg';
    case 'nonveg':
      return true;
  }
}

/**
 * CODE-LEVEL safety guardrail executed on every add_to_cart, preview_order, and place_order call
 * regardless of whether the caller is the Genie web agent or an external MCP client.
 */
export function checkDishGuardrails(
  user: Pick<UserProfile, 'diet' | 'allergens'>,
  dish: Pick<DishRow, 'name' | 'veg_type' | 'jain_friendly' | 'allergens'>,
  restaurant?: Pick<RestaurantRow, 'name' | 'is_open'>
): GuardrailCheckResult {
  const reasons: string[] = [];
  const conflictingAllergens: string[] = [];
  let code: GuardrailCheckResult['code'];

  // 1. Closed restaurant check
  if (restaurant && !restaurant.is_open) {
    code = 'RESTAURANT_CLOSED';
    reasons.push(`${restaurant.name} is currently closed and not accepting orders.`);
  }

  // 2. Allergen check (strict intersection — life-safety priority)
  const userAllergens = new Set(normalizeAllergens(user.allergens));
  const dishAllergens = parseAllergensJson(dish.allergens);
  for (const allergen of dishAllergens) {
    if (userAllergens.has(allergen)) {
      conflictingAllergens.push(allergen);
    }
  }
  // Also catch explicit egg allergen even if only veg_type=egg is flagged
  if (userAllergens.has('egg') && dish.veg_type === 'egg' && !conflictingAllergens.includes('egg')) {
    conflictingAllergens.push('egg');
  }
  if (conflictingAllergens.length > 0) {
    code = code || 'ALLERGEN_VIOLATION';
    reasons.push(
      `Blocked allergen guardrail: "${dish.name}" contains ${conflictingAllergens.join(', ')}, which is listed in your allergen profile.`
    );
  }

  // 3. Diet check
  const jainFriendly = Boolean(dish.jain_friendly);
  if (!isDishAllowedForDiet(user.diet, dish.veg_type, jainFriendly)) {
    code = code || 'DIET_VIOLATION';
    if (user.diet === 'jain') {
      reasons.push(
        `Blocked diet guardrail: "${dish.name}" is not Jain-friendly (${dish.veg_type}${jainFriendly ? '' : ', contains non-Jain ingredients'}).`
      );
    } else {
      reasons.push(
        `Blocked diet guardrail: "${dish.name}" is ${dish.veg_type}, which conflicts with your "${user.diet}" diet preference.`
      );
    }
  }

  return {
    allowed: reasons.length === 0,
    code,
    reasons,
    conflicting_allergens: conflictingAllergens,
  };
}
