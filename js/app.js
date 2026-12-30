// The choices every tab shares, and which crops those choices allow.
import { makeBranches, withProfit } from "./drawings.js";
import * as P from "./planner.js";
import { RANCHES } from "./ranch.js";
import { gold, h, named, number } from "./ui.js";

export const KINDS = ["farm", "ocean", "fruit"];
export const SORTS = ["Most profit", "Soonest harvest", "Cheapest seeds"];
const STORE = "coral-island-crop-helper";
const LIMITS = {
  season: [0, 3], day: [1, P.SEASON_DAYS], tiles: [1, 9999], gold: [0, 99999999], rank: [0, 6], kind: [0, 2],
  quality: [0, 4], carry: [0, 1], sort: [0, SORTS.length - 1], festival_year: [0, 2], festival_quality: [0, 4],
  hearts: [0, 10], profit_view: [0, P.VIEWS.length - 1], ranch_view: [0, 1], unlock_view: [0, 2],
};

export const settings = {
  season: 0, day: 1, tiles: 20, gold: 0, rank: 0, kind: 0, machines: [], quality: 0, carry: 0, sort: 0,
  festival_year: 0, festival_quality: 2, festival_crates: [],
  profit_view: 1, hearts: 5, ranch_view: 0, ranches: ["Coop", "Barn"],
  given: [], unlock_view: 0, seeds_open: [],
};
export const data = {}; // table -> rows, filled by loadData

const dayIn = {}; // season -> the day last looked at, to return to
let listener = () => {};
let queued = false;

export async function loadData() {
  const tables = ["crops", "trees", "animals", "recipes", "machines", "upgrades", "festival"];
  // These three are kept whole: {villagers, everyone, names, kinds}, {altars, milestones, points} and {ranks, skills, seeds}.
  const wholes = { villagers: "gifts", offerings: "offerings", unlocks: "unlocks" };
  await Promise.all([...tables, ...Object.keys(wholes)].map(async (table) => {
    const response = await fetch(`data/${table}.json`);
    if (!response.ok) throw new Error(`data/${table}.json: ${response.status}`);
    const content = await response.json();
    data[wholes[table] ?? table] = table in wholes ? content : content[table];
    if (content.large_chance) data.largeChance = content.large_chance;
  }));
}

export const onChange = (action) => { listener = action; };

export const clamp = (key, value) => Math.min(Math.max(Math.trunc(value), LIMITS[key][0]), LIMITS[key][1]);

export function change(key, value) {
  if (key === "day" && (value > P.SEASON_DAYS || value < 1)) {
    // One past the end of the month starts the next season, and one before it goes back.
    settings.season = (settings.season + (value < 1 ? 3 : 1)) % 4;
    settings.day = value < 1 ? P.SEASON_DAYS : 1;
  } else if (key === "season" && value !== settings.season) {
    dayIn[settings.season] = settings.day;
    settings.season = value;
    settings.day = dayIn[value] ?? 1;
  } else {
    settings[key] = value;
  }
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
  } catch { /* private browsing: the choices just aren't remembered */ }
  if (queued) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    listener();
  });
}

export function loadSettings() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(STORE));
  } catch { /* unreadable: start afresh */ }
  if (!saved || typeof saved !== "object") return;
  for (const key of Object.keys(LIMITS)) {
    if (Number.isFinite(saved[key])) settings[key] = clamp(key, saved[key]);
  }
  if (Array.isArray(saved.festival_crates)) {
    settings.festival_crates = saved.festival_crates.filter((crate) => typeof crate === "string");
  }
  if (Array.isArray(saved.seeds_open)) settings.seeds_open = saved.seeds_open.filter((id) => typeof id === "string");
  if (Array.isArray(saved.given)) settings.given = saved.given.filter((key) => typeof key === "string");
  if (Array.isArray(saved.ranches)) settings.ranches = Object.keys(RANCHES).filter((name) => saved.ranches.includes(name));
  if (Array.isArray(saved.machines)) {
    settings.machines = Object.keys({ ...P.MACHINES, ...P.ANIMAL_MACHINES }).filter((key) => saved.machines.includes(key));
  }
}

// --- What the choices mean ---

export const today = () => settings.season * P.SEASON_DAYS + settings.day - 1;
export const isFruit = () => KINDS[settings.kind] === "fruit";
export const budget = () => (settings.gold > 0 ? settings.gold : -1);
export const quality = () => P.QUALITIES[settings.quality];

// Last day that counts. Fruit plants live for two seasons, so they are judged on their whole life.
export function horizon(useCarry) {
  const seasons = isFruit() || (useCarry && settings.carry === 1) ? 2 : 1;
  return (settings.season + seasons) * P.SEASON_DAYS - 1;
}

const atCaravan = (crop) => crop.sources.some((source) => source.shop === "Ben's caravan"
  && source.rank <= settings.rank && source.seasons.includes(settings.season));

// Crops that can be planted and sold with the current choices: {found: [{crop, sale}], leftOut}.
// `leftOut` groups the rest by a short reason: {reason: [crop, ...]}.
export function findCrops(advanced) {
  const found = [];
  const leftOut = {};
  const until = horizon(advanced);
  for (const crop of data.crops) {
    if (crop.kind !== KINDS[settings.kind] || !crop.seasons.includes(settings.season)) continue;
    let reason = "";
    if (crop.rank > settings.rank) {
      reason = "Rank " + P.RANKS[crop.rank];
    } else if (!P.seedsSold(crop, settings.season)) {
      reason = "No seeds now";
    } else if (!P.harvestDays(crop, today(), until).length) {
      reason = P.harvestDays(crop, today(), until + P.SEASON_DAYS).length ? "Ready next season" : "Too late";
    }
    if (reason) (leftOut[reason] ??= []).push(crop);
    else found.push({ crop, sale: P.sale(crop, settings.machines, advanced ? quality() : "base") });
  }
  return { found, leftOut };
}

// Faded pictures of the crops that were left out, grouped by reason.
export function leftOutRow(leftOut) {
  const groups = Object.entries(leftOut).sort(([, a], [, b]) => a[0].rank - b[0].rank);
  return groups.map(([reason, crops]) => h("span.group", {}, reason, crops.map((crop) => {
    const caravan = reason.startsWith("Rank") && atCaravan(crop) ? ", or Ben's caravan on weekends" : "";
    return named(crop.item, 24, `${crop.name}\n${reason}${caravan}`);
  })));
}

export const stripRun = (crop, plantings, harvests, value, advanced) => ({
  today: today(), until: horizon(advanced), plantings, harvests, seed: crop.id, crop: crop.item,
  last: P.lastProfitableDay(crop, today(), horizon(advanced), value),
});

// What a pipeline needs to draw one plant, from seed to the finest product.
// Given `profit`, which turns a price and its machine hours into a profit, every way of selling shows its own. Then
// `sold` is the best way, `goods` and `seeds` how many are sold and bought, `share` how many tiles to split it over,
// `days` how many days, as {growing, making}, and `scope` says in the tips what the profit is for.
export function plantFlow(plant, withQuality, { sold, profit, goods, seeds, share = 1, days, scope, seedTip, seedPage = "" } = {}) {
  const chosen = sold?.via;
  const price = plant.sell[withQuality] ?? plant.sell.base;
  const item = {
    icon: plant.item, text: (plant.yield > 1 ? `${plant.yield} × ` : "") + gold(price), tip: plant.name,
    page: "item:" + plant.item, chosen: chosen === "Raw",
  };
  const start = { icon: plant.id, text: gold(plant.cost), tip: "Seeds for " + plant.name, page: seedPage };
  if (plant.area > 1) Object.assign(start, { sub: `${plant.area} tiles`, tone: "muted" });
  const grow = [`${plant.first_yield ?? plant.grow} days`];
  if (plant.regrow > 0) grow.push(`+${plant.regrow}d${plant.max_harvests > 0 ? `, ${plant.max_harvests} times` : " each"}`);
  const sum = profit && {
    share, days, total: profit(sold.value, sold.hours), scope,
    goods: { icon: sold.icon, text: `${gold(sold.value)} × ${number(goods)}`, tip: `${sold.name}\n${number(goods)} sold for ${gold(sold.value)} each` },
    seeds: { icon: plant.id, text: `${gold(plant.cost)} × ${number(seeds)}`, tip: seedTip ?? `Seeds\n${number(seeds)} bought for ${gold(plant.cost)} each` },
  };
  return {
    sum, start, grow, item: profit ? withProfit(item, profit(price, 0), scope, Boolean(days)) : item,
    branches: makeBranches(plant.products, withQuality, { chosen, profit, scope, fine: Boolean(days), owned: profit ? settings.machines : undefined }),
  };
}

// Crops a plan may use, including next season's when those harvests count.
export function planCrops() {
  const next = (settings.season + 1) % 4;
  const both = horizon(true) >= (settings.season + 1) * P.SEASON_DAYS;
  return data.crops.filter((crop) => crop.kind === KINDS[settings.kind] && crop.rank <= settings.rank
    && (crop.seasons.includes(settings.season) || (both && crop.seasons.includes(next))));
}
