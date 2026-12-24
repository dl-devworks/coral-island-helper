// Harvest Festival calculator: fill six crates, see the score, the prize and whether it beats Bobby.
import { change, data, settings } from "./app.js";
import { scoreBar } from "./drawings.js";
import * as F from "./festival.js";
import { ANIMAL_MACHINES, MACHINES, QUALITIES, RANKS, machineName } from "./planner.js";
import { capital, chip, fill, gold, h, matches, named, picture } from "./ui.js";

// A picture for each category's button.
const CATEGORY_ICONS = {
  Vegetables: "item_21006", Fruits: "item_21002", Flowers: "item_21014",
  Coop: "item_31002", Barn: "item_31004", Artisan: "item_41069",
};
let category = "Vegetables";

const crates = h("div.crates");
const variety = h("div.variety");
const title = h("h2", { "aria-live": "polite" });
const next = h("span"); // how far the next prize is
const bar = h("div");
const search = h("input", { type: "search", placeholder: "Search items", "aria-label": "Search items", oninput: drawPicker });
const categoryButtons = F.CATEGORIES.map((name) => h("button.choice", {
  type: "button", tip: name, onclick: () => choose(name),
}, picture(CATEGORY_ICONS[name], 22), h("span", {}, name)));
const qualityButtons = QUALITIES.map((name, index) => h(`button.choice.${name}`, {
  type: "button", onclick: () => change("festival_quality", index),
}, capital(name)));
const categoryTitle = h("h3.only-phone");
const grid = h("div.tiles");
// What can't be made yet is folded away, so the list stays short.
const laterGrid = h("div.tiles");
const laterTitle = h("summary");
const later = h("details", { ontoggle: drawPicker }, laterTitle, laterGrid);
const mini = h("div.mini-crates", { "aria-hidden": "true" }); // phones: the crates stay in view while picking
const fillButton = h("button.choice.main", {
  type: "button", "data-tip": "Fills the free crates with the best of the chosen quality that you can make",
  onclick: () => save(F.bestDisplay(data.festival, settings.festival_quality, settings.rank, settings.machines, entries())),
}, "Fill for me");
const picker = h("section.card.picker", {}, mini,
  h("div.choices", {}, h("div", {}, categoryButtons), search, h("div", {}, qualityButtons)),
  categoryTitle, grid, later);
export const panels = [
  h("section.card.display", {},
    h("div", {}, crates, h("div.under", {}, variety, h("div.actions", {},
      fillButton,
      h("button.choice", { type: "button", onclick: () => save([]) }, "Empty")))),
    h("div.result", {}, h("div.title", {}, title, next), bar)),
  picker,
];

// The crates are remembered as "<item id>:<quality>".
const entries = () => settings.festival_crates.map((text) => {
  const [id, quality] = text.split(":");
  return { item: data.festival.find((item) => item.id === id), quality: Math.min(Math.max(Math.trunc(quality) || 0, 0), 4) };
}).filter((entry) => entry.item).slice(0, F.CRATES);

const save = (list) => change("festival_crates", list.map((entry) => `${entry.item.id}:${entry.quality}`));

// Many bottles and jars look alike, so they carry a small picture of what they are made from.
const sources = new Map();
const owners = new Map(); // animal goods -> {animal, golden}
function learnSources() {
  for (const plant of [...data.crops, ...data.trees]) for (const product of plant.products) sources.set(product.id, plant.item);
  for (const animal of data.animals) {
    for (const item of animal.produce) {
      owners.set(item.id, { animal, golden: item.size.endsWith("Golden") });
      for (const product of item.products) {
        sources.set(product.id, item.id);
        if (!owners.has(product.id)) owners.set(product.id, { animal });
      }
    }
  }
}
const madeFrom = (id) => (sources.has(id) ? h("i.source", {}, picture(sources.get(id), 20)) : null);

// An item's picture with its festival points. Used for the crates and for the items to pick from.
function tile(entry, key, hint, size, action, needs) {
  const quality = QUALITIES[entry.quality];
  return h(`button.tile.${quality}${needs ? ".dim" : ""}`, {
    type: "button", "data-key": key, onclick: action,
    tip: `${capital(quality)} ${entry.item.name.toLowerCase()}\n${gold(F.price(entry))}, ${F.points(entry)} points${hint ? "\n" + hint : ""}`,
  }, picture(entry.item.id, size), h("b", {}, String(F.points(entry))), madeFrom(entry.item.id), needs);
}

// What an item still needs: {hint, mark}, where the mark is a small picture of the animal or machine, or the town rank.
function missing(item) {
  const machines = item.machines.filter((key) => !settings.machines.includes(key));
  const needs = machines.map((key) => machineName(key).toLowerCase());
  const rank = item.rank > settings.rank ? RANKS[item.rank] : "";
  if (rank) needs.unshift("town rank " + rank);
  const { animal, golden } = (item.hard && owners.get(item.id)) || {};
  if (animal) needs.push(golden ? `a contest-winning ${animal.name.toLowerCase()}` : `${/^[AEIOU]/.test(animal.name) ? "an" : "a"} ${animal.name.toLowerCase()}`);
  return {
    hint: [needs.length && "Needs " + needs.join(", "), item.hard && !animal && "Hard to get"].filter(Boolean).join("\n"),
    mark: h("i.needs", {}, animal ? picture("animal_" + animal.key, 22) : item.hard ? "?"
      : machines.length ? picture("machine_" + machines[0], 22) : rank),
  };
}
const canMake = (item) => F.canMake(item, settings.rank, settings.machines);

function choose(name) {
  category = name;
  search.value = "";
  drawPicker();
}

export function refresh() {
  if (!sources.size) learnSources();
  const filled = entries();
  const found = F.categories(filled);
  const wanting = F.CATEGORIES.filter((name) => !found.includes(name));
  // A free crate shows a category that would still add points.
  fill(crates, filled.map((entry, index) => {
    const { hint, mark } = canMake(entry.item) ? {} : missing(entry.item);
    return tile(entry, "crate-" + index, [hint, "Click to take out"].filter(Boolean).join("\n"), 56,
      () => save(entries().filter((_entry, other) => other !== index)), mark);
  }),
  Array.from({ length: F.CRATES - filled.length }, (_, index) => wanting[index]
    ? h("button.tile.empty", {
      type: "button", "data-key": "crate-" + (filled.length + index), onclick: () => {
        choose(wanting[index]);
        picker.scrollIntoView({ block: "nearest", behavior: "smooth" });
      },
      tip: `Add from ${wanting[index]}\n+${F.CATEGORY_POINTS} points for something new`,
    }, picture(CATEGORY_ICONS[wanting[index]], 48), h("i", {}, "+"))
    : h("span.tile.empty", { tip: "Pick any item below", role: "img" }, h("i", {}, "+"))));
  fillButton.disabled = filled.length === F.CRATES;
  variety.hidden = !filled.length;
  fill(variety, F.CATEGORIES.map((name) => named(CATEGORY_ICONS[name], 26,
    `${name}: ${found.includes(name) ? "+6 points" : "6 more points if you add one"}`, found.includes(name) ? "" : "dim")),
  h("span.muted", { tip: `${F.CATEGORY_POINTS} points for each different kind`, role: "img" }, `+${found.length * F.CATEGORY_POINTS}`));

  const total = F.score(filled);
  const rival = F.BOBBY[settings.festival_year];
  title.textContent = `${total} points`
    + (total > rival ? ", beats Bobby" : total > 0 ? `, ${rival - total + 1} more to beat Bobby` : "");
  title.className = total > rival ? "good" : "";
  fill(mini, Array.from({ length: F.CRATES }, (_, index) => h("span", {}, filled[index] ? picture(filled[index].item.id, 28) : null)),
    h("b", { class: title.className }, String(total)));
  const goal = F.PRIZES.find((step) => step.points > total);
  fill(next, goal && total > 0 ? chip(goal.icon, `+${goal.points - total}`, `${goal.points - total} more points for:\n${goal.name}`) : null);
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
    item, quality: settings.festival_quality, can: canMake(item),
  })).sort((a, b) => b.can - a.can || F.better(a, b));
  const draw = (entry) => {
    const { hint, mark } = entry.can ? {} : missing(entry.item);
    return tile(entry, "pick-" + entry.item.id, hint, 42, () => {
      if (entries().length < F.CRATES) save([...entries(), entry]);
      else for (const node of [crates, mini]) node.animate([{ opacity: 0.2 }, { opacity: 1 }], 400); // no room
    }, mark);
  };
  const front = choices.filter((entry) => wanted || entry.can); // a search shows everything it finds
  const folded = choices.filter((entry) => !wanted && !entry.can);
  // With no machines there are no artisan goods, so offer the machines instead.
  const machines = Object.keys({ ...MACHINES, ...ANIMAL_MACHINES })
    .filter((key) => folded.some((entry) => entry.item.machines.includes(key)));
  fill(grid, front.length ? front.map(draw) : !choices.length ? h("p.muted", {}, "Nothing called that.")
    : machines.map((key) => h("button.tile.machine-tile", {
      type: "button", tip: `I have this: ${machineName(key).toLowerCase()}`, onclick: () => change("machines", [...settings.machines, key]),
    }, picture("machine_" + key, 42), h("i", {}, "+"))));
  later.hidden = !folded.length;
  laterTitle.textContent = `Not yet (${folded.length})`;
  fill(laterGrid, later.open ? folded.map(draw) : null);
}
