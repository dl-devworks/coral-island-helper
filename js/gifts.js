// Who likes what. A villager's word on one thing counts more than their word on its kind.
export const FEELINGS = ["love", "like", "dislike", "hate"];

const direct = (person, gift) => FEELINGS.find((feeling) => person[feeling].includes(gift));

// "love", "like", "dislike", "hate", or undefined when this villager has no opinion of their own.
export function feeling(person, gift, { kinds }) {
  const said = direct(person, gift);
  if (said) return said;
  // Of several kinds, the narrowest is meant: wine rather than all artisan goods.
  const size = (kind) => (sizes.get(kinds) ?? countKinds(kinds))[kind];
  const kind = (kinds[gift] ?? []).filter((name) => direct(person, name)).sort((a, b) => size(a) - size(b))[0];
  return kind && direct(person, kind);
}

const sizes = new WeakMap();
function countKinds(kinds) {
  const count = {};
  for (const names of Object.values(kinds)) for (const name of names) count[name] = (count[name] ?? 0) + 1;
  sizes.set(kinds, count);
  return count;
}

// {love: [villager...], like: [...], ...} for one gift.
export function opinions(gift, gifts) {
  const found = { love: [], like: [], dislike: [], hate: [] };
  for (const person of gifts.villagers) found[feeling(person, gift, gifts)]?.push(person);
  return found;
}

const YEAR = 112;
export const daysUntil = ([season, day], today) => (season * 28 + day - 1 - today + YEAR) % YEAR;
