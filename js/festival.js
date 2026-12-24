// Scoring for the Harvest Festival display (Fall 15), the same as scripts/festival.gd in the Godot app.
// The numbers come from https://coralisland.fandom.com/wiki/Harvest_Festival: they are not in the
// game data we have. An entry is {item, quality}, where quality runs from 0 (base) to 4 (osmium).
import { QUALITIES } from "./planner.js";

export const CRATES = 6;
export const CATEGORIES = ["Vegetables", "Fruits", "Flowers", "Coop", "Barn", "Artisan"];
export const CATEGORY_POINTS = 6;
export const MOST_POINTS = 186;
export const YEARS = ["Year 1", "Year 2", "Year 3+"];
export const BOBBY = [96, 130, 148]; // the best display the rival can bring each year
export const PRIZES = [
  { points: 0, name: "Flower bouquet", icon: "item_80065" },
  { points: 75, name: "Mooncake", icon: "item_80003" },
  { points: 110, name: "Sprinkler II and 2 mooncakes", icon: "item_65014" },
  { points: 140, name: "Graven Giants ring and 3 mooncakes", icon: "item_120376" },
  { points: 160, name: "Stamina fruit and 4 mooncakes", icon: "item_100008" },
];

export const price = (entry) => entry.item.sell[QUALITIES[entry.quality]];

// 1 to 5 for the price (every 100g, up to 400g), times 1 to 5 for the quality.
export const points = (entry) => (Math.min(Math.floor(price(entry) / 100), 4) + 1) * (entry.quality + 1);

export const categories = (entries) => [...new Set(entries.map((entry) => entry.item.category))];

export const score = (entries) =>
  entries.reduce((total, entry) => total + points(entry), categories(entries).length * CATEGORY_POINTS);

export const prize = (total) => PRIZES.findLast((step) => total >= step.points);

export const canMake = (item, rank, machines) =>
  !item.hard && item.rank <= rank && item.machines.every((key) => machines.includes(key));

// Better first: more points, then the cheaper item, since that is usually easier to get.
export const better = (a, b) =>
  points(b) - points(a) || a.item.sell.base - b.item.sell.base || (a.item.name < b.item.name ? -1 : 1);

// The highest scoring display at one quality, around the entries already `kept`. Usually one item per category,
// but a category is skipped when a second helping of something better is worth more than its 6 points.
export function bestDisplay(items, quality, rank, machines, kept = []) {
  const tops = CATEGORIES.map((category) => items
    .filter((item) => item.category === category && canMake(item, rank, machines))
    .map((item) => ({ item, quality })).sort(better)[0]).filter(Boolean).sort(better);
  const display = [...kept];
  while (tops.length && display.length < CRATES) {
    const used = categories(display);
    const isNew = (entry) => !used.includes(entry.item.category);
    const gain = (entry) => points(entry) + (isNew(entry) ? CATEGORY_POINTS : 0);
    display.push(tops.reduce((best, entry) =>
      (gain(entry) - gain(best) || isNew(entry) - isNew(best)) > 0 ? entry : best));
  }
  return display;
}
