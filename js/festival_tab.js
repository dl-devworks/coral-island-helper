// Harvest Festival calculator: fill six crates, see the score, the prize and whether it beats Bobby.
import { change, data, settings } from "./app.js";
import { scoreBar } from "./drawings.js";
import * as F from "./festival.js";
import { QUALITIES, RANKS, machineName } from "./planner.js";
import { capital, fill, gold, h, matches, named, picture } from "./ui.js";

// A picture for each category's button.
const CATEGORY_ICONS = {
  Vegetables: "item_21006", Fruits: "item_21002", Flowers: "item_21014",
  Coop: "item_31002", Barn: "item_31004", Artisan: "item_41069",
};
let category = "Vegetables";

const crates = h("div.crates");
const variety = h("div.variety");
const title = h("h2", { "aria-live": "polite" });
const bar = h("div");
const search = h("input", { type: "search", placeholder: "Search items", "aria-label": "Search items", oninput: drawPicker });
const categoryButtons = F.CATEGORIES.map((name) => h("button.choice", {
  type: "button", tip: name, onclick: () => {
    category = name;
    search.value = "";
    drawPicker();
  },
}, picture(CATEGORY_ICONS[name], 22), h("span", {}, name)));
const qualityButtons = QUALITIES.map((name, index) => h(`button.choice.${name}`, {
  type: "button", onclick: () => change("festival_quality", index),
}, capital(name)));
const categoryTitle = h("h3.only-phone");
const grid = h("div.tiles");
export const panels = [
  h("section.card.display", {}, h("div", {}, crates, variety), h("div.result", {}, title, bar)),
  h("section.card.picker", {}, h("div.choices", {}, h("div", {}, categoryButtons), search, h("div", {}, qualityButtons)),
    categoryTitle, grid),
];
// Buttons for the control strip.
export const buttons = [
  h("button.choice", {
    type: "button", "data-tip": "The best display of the chosen quality, from what your town rank and machines allow",
    onclick: () => save(F.bestDisplay(data.festival, settings.festival_quality, settings.rank, settings.machines)),
  }, "Fill for me"),
  h("button.choice", { type: "button", onclick: () => save([]) }, "Empty"),
];

// The crates are remembered as "<item id>:<quality>".
const entries = () => settings.festival_crates.map((text) => {
  const [id, quality] = text.split(":");
  return { item: data.festival.find((item) => item.id === id), quality: Math.min(Math.max(Math.trunc(quality) || 0, 0), 4) };
}).filter((entry) => entry.item).slice(0, F.CRATES);

const save = (list) => change("festival_crates", list.map((entry) => `${entry.item.id}:${entry.quality}`));

// Many bottles and jars look alike, so they carry a small picture of what they are made from.
const sources = new Map();
function madeFrom(id) {
  if (!sources.size) {
    for (const plant of [...data.crops, ...data.trees]) for (const product of plant.products) sources.set(product.id, plant.item);
    for (const animal of data.animals) {
      for (const item of animal.produce) for (const product of item.products) sources.set(product.id, item.id);
    }
  }
  return sources.has(id) ? h("i.source", {}, picture(sources.get(id), 20)) : null;
}

// An item's picture with its festival points. Used for the crates and for the items to pick from.
function tile(entry, key, hint, size, action, dim = false) {
  const quality = QUALITIES[entry.quality];
  return h(`button.tile.${quality}${dim ? ".dim" : ""}`, {
    type: "button", "data-key": key, onclick: action,
    tip: `${capital(quality)} ${entry.item.name.toLowerCase()}\n${gold(F.price(entry))}, ${F.points(entry)} points${hint ? "\n" + hint : ""}`,
  }, picture(entry.item.id, size), h("b", {}, String(F.points(entry))), madeFrom(entry.item.id));
}

function missing(item) {
  const needs = item.machines.filter((key) => !settings.machines.includes(key)).map((key) => machineName(key).toLowerCase());
  if (item.rank > settings.rank) needs.unshift("town rank " + RANKS[item.rank]);
  return needs.length ? "Needs " + needs.join(", ") : "Hard to get";
}

export function refresh() {
  const filled = entries();
  fill(crates, Array.from({ length: F.CRATES }, (_, index) => filled[index]
    ? tile(filled[index], "crate-" + index, "Click to take out", 56, () => save(entries().filter((_entry, other) => other !== index)))
    : h("span.tile.empty", { tip: "Pick an item below", role: "img" }, "+")));
  const found = F.categories(filled);
  fill(variety, F.CATEGORIES.map((name) => named(CATEGORY_ICONS[name], 26,
    `${name}: ${found.includes(name) ? "+6 points" : "6 more points if you add one"}`, found.includes(name) ? "" : "dim")),
  h("span.muted", {}, `+${found.length * F.CATEGORY_POINTS} for variety`));

  const total = F.score(filled);
  const rival = F.BOBBY[settings.festival_year];
  title.textContent = `${total} points`
    + (total > rival ? ", beats Bobby" : total > 0 ? `, ${rival - total + 1} more to beat Bobby` : "");
  title.className = total > rival ? "good" : "";
  fill(bar, scoreBar(total, rival));
  drawPicker();
}

function drawPicker() {
  const wanted = search.value.trim();
  // No category is lit while searching, because a search covers all of them.
  categoryTitle.textContent = wanted ? "Found" : category;
  F.CATEGORIES.forEach((name, index) => categoryButtons[index].setAttribute("aria-pressed", String(name === category && !wanted)));
  qualityButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === settings.festival_quality)));
  const choices = data.festival.filter((item) =>
    (wanted ? matches(item.name, wanted) : item.category === category)).map((item) => ({
    item, quality: settings.festival_quality, can: F.canMake(item, settings.rank, settings.machines),
  })).sort((a, b) => b.can - a.can || F.better(a, b));
  fill(grid, choices.length ? choices.map((entry) => tile(entry, "pick-" + entry.item.id, entry.can ? "" : missing(entry.item), 42, () => {
    if (entries().length < F.CRATES) save([...entries(), entry]);
    else crates.animate([{ opacity: 0.3 }, { opacity: 1 }], 300); // no room
  }, !entry.can)) : h("p.muted", {}, "Nothing called that."));
}
