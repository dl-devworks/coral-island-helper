// Crop maths, the same as scripts/planner.gd in the Godot app.
// Days are counted from 0 = Spring 1 and run on past the end of the year.

export const SEASON_DAYS = 28;
export const SEASONS = ["Spring", "Summer", "Fall", "Winter"];
export const RANKS = ["F", "E", "D", "C", "B", "A", "S"];
export const QUALITIES = ["base", "bronze", "silver", "gold", "osmium"];

const KEEP = 20; // how many ways of reaching each day bestPlan follows up

// Machines that can process crops, by their key in the data.
export const MACHINES = {
  PreserveJar: "Jar", Keg: "Keg", BeeHouse: "Bee house", Barrel: "Barrel",
  Mill: "Mill", Loom: "Loom", CheesePress: "Cheese press", Dehydrator: "Dehydrator",
};
// Machines for animal produce only. They matter for the festival.
export const ANIMAL_MACHINES = { MayoniseMachine: "Mayonnaise machine", OilPress: "Oil press" };

export const machineName = (key) => MACHINES[key] ?? ANIMAL_MACHINES[key] ?? key;

const mod = (a, b) => ((a % b) + b) % b;

export const seasonOf = (day) => mod(Math.floor(day / SEASON_DAYS), 4);
export const dayOfSeason = (day) => mod(day, SEASON_DAYS) + 1;
export const dayLabel = (day) => `${SEASONS[seasonOf(day)]} ${dayOfSeason(day)}`;

// The best price for one harvested crop, using only the machines owned: {value, via, hours, steps}.
// Machines keep a crop's quality: the raw game tables have a recipe per quality.
export function sale(crop, owned, quality = "base") {
  let best = { value: crop.sell[quality] ?? crop.sell.base, via: "Raw", hours: 0, steps: [] };
  for (const product of crop.products) {
    if (!product.steps.every((step) => owned.includes(step.key))) continue;
    const value = product.sell[quality] ?? product.sell.base;
    if (value > best.value) {
      best = { value, via: `${product.name} (${product.machine})`, hours: product.hours, steps: product.steps };
    }
  }
  return best;
}

// Whether any shop stocks the seeds in this season.
export const seedsSold = (crop, season) => crop.sources.some((source) => source.seasons?.includes(season));

// How many of each machine it takes to finish one harvest before the next: {key: count}.
export function machinesNeeded(steps, cropsPerHarvest, daysBetween) {
  const needed = {};
  for (const step of steps) {
    needed[step.key] = Math.ceil((cropsPerHarvest * step.hours) / (24 * Math.max(daysBetween, 1)));
  }
  return needed;
}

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
// A state is the gold that will be at hand on this day and the next 5 (the longest machine time).
export function bestPlan(crops, start, horizon, tiles, budget, owned, quality = "base") {
  const opening = budget < 0 ? 1e9 : budget;
  const options = [];
  for (const crop of crops) {
    const sold = sale(crop, owned, quality);
    if (crop.area <= tiles) options.push({ crop, sold, wait: budget < 0 ? 0 : Math.ceil(sold.hours / 24) });
  }
  let best = { gold: Array(6).fill(opening), steps: [] };
  const states = new Map([[start, [best]]]);
  const reach = (day, state) => {
    if (states.has(day)) states.get(day).push(state);
    else states.set(day, [state]);
  };
  for (let day = start; day <= horizon; day++) {
    const season = seasonOf(day);
    const open = day === horizon ? [] : options
      .filter(({ crop }) => seedsSold(crop, season))
      .map((option) => ({ ...option, days: harvestDays(option.crop, day, horizon) }));
    for (const state of prune(states.get(day) ?? [])) {
      const gold = state.gold;
      if (gold[5] > best.gold[5]) best = state;
      if (day === horizon) continue;
      reach(day + 1, { gold: [...gold.slice(1), gold[5]], steps: state.steps });
      for (const { crop, sold, wait, days } of open) {
        const units = Math.min(Math.floor(tiles / crop.area), Math.floor(gold[0] / crop.cost));
        if (units === 0) continue;
        const earned = units * sold.value * crop.yield;
        for (let count = 1; count <= days.length; count++) {
          const free = days[count - 1];
          const next = [];
          for (let ahead = 0; ahead < 6; ahead++) {
            let paid = 0;
            for (let harvest = 0; harvest < count; harvest++) {
              if (days[harvest] + wait <= free + ahead) paid++;
            }
            next.push(gold[Math.min(free + ahead - day, 5)] - units * crop.cost + paid * earned);
          }
          reach(free, {
            gold: next,
            steps: [...state.steps, { day, crop, units, harvests: days.slice(0, count), sale: sold }],
          });
        }
      }
    }
    states.delete(day);
  }
  return { profit: best.gold[5] - opening, steps: best.steps };
}

// Drops states that another one matches or beats on every day, and all but the richest few.
function prune(states) {
  states.sort((a, b) => b.gold[5] - a.gold[5]
    || (a.steps.length && b.steps.length ? a.steps[0].day - b.steps[0].day : 0));
  const kept = [];
  for (const state of states) {
    if (kept.length === KEEP) break;
    if (!kept.some((other) => other.gold.every((amount, i) => amount >= state.gold[i]))) kept.push(state);
  }
  return kept;
}
