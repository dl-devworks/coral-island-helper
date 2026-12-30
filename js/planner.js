// Crop maths. It matches scripts/planner.gd in the Godot app, except that machine time only counts for profit per day:
// everywhere else, whatever you harvest sells the same day.
// Days are counted from 0 = Spring 1 and run on past the end of the year.

export const SEASON_DAYS = 28;
export const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
export const RANKS = ["F", "E", "D", "C", "B", "A", "S"];
export const QUALITIES = ["base", "bronze", "silver", "gold", "osmium"];

// Machines that can process crops, by their key in the data.
export const MACHINES = {
  PreserveJar: "Jar", Keg: "Keg", BeeHouse: "Bee house", Barrel: "Barrel",
  Mill: "Mill", Loom: "Loom", CheesePress: "Cheese press", Dehydrator: "Dehydrator",
};
// Machines for animal produce only.
export const ANIMAL_MACHINES = { MayoniseMachine: "Mayonnaise machine", OilPress: "Oil press" };

export const machineName = (key) => MACHINES[key] ?? ANIMAL_MACHINES[key] ?? key;

const mod = (a, b) => ((a % b) + b) % b;

export const seasonOf = (day) => mod(Math.floor(day / SEASON_DAYS), 4);
export const dayOfSeason = (day) => mod(day, SEASON_DAYS) + 1;
export const dayLabel = (day) => `${SEASONS[seasonOf(day)]} ${dayOfSeason(day)}`;

// The ways to sell one harvested crop, using only the machines owned: [{value, via, name, icon, hours}].
// Machines keep a crop's quality: the raw game tables have a recipe per quality.
export function ways(crop, owned, quality = "base") {
  return [
    { value: crop.sell[quality] ?? crop.sell.base, via: "Raw", name: crop.name, icon: crop.item, hours: 0 },
    ...crop.products.filter((product) => product.steps.every((step) => owned.includes(step.key))).map((product) => ({
      value: product.sell[quality] ?? product.sell.base, via: `${product.name} (${product.machine})`,
      name: product.name, icon: product.id, hours: product.hours,
    })),
  ];
}

// The way with the highest price.
export const sale = (crop, owned, quality) =>
  ways(crop, owned, quality).reduce((best, way) => (way.value > best.value ? way : best));

// Whether any shop stocks the seeds in this season.
export const seedsSold = (crop, season) => crop.sources.some((source) => source.seasons?.includes(season));

// Last day a crop planted on `start` can be harvested, or -1 if it can't be planted then.
export function lastGrowingDay(crop, start, horizon) {
  if (!crop.seasons.includes(seasonOf(start))) return -1;
  let end = (Math.floor(start / SEASON_DAYS) + 1) * SEASON_DAYS - 1;
  while (end < horizon && crop.seasons.includes(seasonOf(end + 1))) end += SEASON_DAYS;
  return Math.min(end, horizon);
}

// Harvest days from a single planting.
export function harvestDays(crop, start, horizon) {
  const days = [];
  const end = lastGrowingDay(crop, start, horizon);
  for (let day = start + crop.grow; day <= end; day += crop.regrow) {
    days.push(day);
    if (crop.regrow === 0 || (crop.max_harvests > 0 && days.length >= crop.max_harvests)) break;
  }
  return days;
}

// Keeps one plot on one crop, replanting whenever another round still pays.
export function schedule(crop, start, horizon, value, replant = true) {
  const plantings = [];
  const harvests = [];
  const earned = value * crop.yield;
  let day = start;
  for (;;) {
    const days = harvestDays(crop, day, horizon);
    const pays = days.length * earned > crop.cost;
    if (!days.length) break;
    if (plantings.length && !(pays && seedsSold(crop, seasonOf(day)))) break;
    plantings.push(day);
    harvests.push(...days);
    const spent = crop.regrow === 0 || days.length === crop.max_harvests;
    if (!replant || !pays || !spent) break;
    day = days[days.length - 1];
  }
  return { plantings, harvests, profit: harvests.length * earned - plantings.length * crop.cost };
}

// What growing a crop earns when it is sold one `way`: {run, value, growing, making}, as one of VIEWS.
// Per day shares a tile's profit over the days until the last harvest is in and has been through the machines.
export const VIEWS = ["Base", "Per tile", "Per day"];
export function earn(crop, start, horizon, way, view) {
  const run = schedule(crop, start, horizon, way.value, view !== 0);
  const growing = run.harvests.at(-1) - start;
  const making = Math.ceil(way.hours / 24);
  const value = [run.profit, run.profit / crop.area, run.profit / crop.area / (growing + making)][view];
  return { run, value, growing, making };
}

// Last day this season on which a single planting still makes money, or -1.
export function lastProfitableDay(crop, start, horizon, value) {
  const seasonEnd = (Math.floor(start / SEASON_DAYS) + 1) * SEASON_DAYS - 1;
  for (let day = seasonEnd; day >= start; day--) {
    if (harvestDays(crop, day, horizon).length * value * crop.yield > crop.cost) return day;
  }
  return -1;
}

// Most profitable order of crops for a field of `tiles`, one crop at a time.
// With a budget (>= 0), each planting covers as many tiles as the gold at hand can buy.
export function bestPlan(crops, start, horizon, tiles, budget, owned, quality = "base") {
  const opening = budget < 0 ? 1e9 : budget;
  const options = crops.filter((crop) => crop.area <= tiles).map((crop) => ({ crop, sold: sale(crop, owned, quality) }));
  // The richest way to have an empty field on each day. More gold never hurts, so the richest is all we need.
  const best = new Map([[start, { gold: opening, steps: [] }]]);
  const reach = (day, state) => {
    if (!best.has(day) || beats(state, best.get(day))) best.set(day, state);
  };
  for (let day = start; day < horizon; day++) {
    const { gold, steps } = best.get(day);
    reach(day + 1, { gold, steps });
    for (const { crop, sold } of options) {
      const units = Math.min(Math.floor(tiles / crop.area), Math.floor(gold / crop.cost));
      if (units === 0 || !seedsSold(crop, seasonOf(day))) continue;
      const days = harvestDays(crop, day, horizon);
      days.forEach((free, index) => reach(free, {
        gold: gold + units * ((index + 1) * sold.value * crop.yield - crop.cost),
        steps: [...steps, { day, crop, units, harvests: days.slice(0, index + 1) }],
      }));
    }
  }
  const { gold, steps } = best.get(horizon);
  return { profit: gold - opening, steps };
}

// More gold is better. For the same gold, be finished sooner, so the field never waits without a reason.
function beats(a, b) {
  const finished = ({ steps }) => steps.at(-1)?.harvests.at(-1) ?? -1;
  return a.gold > b.gold || (a.gold === b.gold && finished(a) < finished(b));
}
