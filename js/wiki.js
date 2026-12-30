// Look anything up, and click through from one page to the next.
// Pages are "item:<id>", "animal:<key>", "machine:<key>" and "upgrade:<number>", at #wiki/<page>.
import { data, plantFlow } from "./app.js";
import { makeBranches, makeStep, miniBars, pipeline } from "./drawings.js";
import { opinions } from "./gifts.js";
import { QUALITIES, RANKS, SEASONS } from "./planner.js";
import { capital, chip, duration, fill, gold, h, matches, picture, round } from "./ui.js";

const GROUPS = ["Crops", "Animals", "Goods", "Machines", "Buildings"];
const BUILDINGS = {
  Coop: "Coop", CoopLvl2: "Coop (level 3)", Barn: "Barn", BarnLvl2: "Barn (level 3)", UnderwaterRanch: "Underwater ranch",
};
const COLORS = { base: "#b9a88a", bronze: "#c07f4a", silver: "#a9b4bd", gold: "#e0b23c", osmium: "#8f7fd0" };
const SAND = "#d3ae62";

export const names = new Map(); // page -> title
const plants = new Map(); // by the item they grow
const prices = new Map(); // item id -> sell prices
const groups = Object.fromEntries(GROUPS.map((title) => [title, []]));
let group = "Crops";
let current = "";

const search = h("input", { type: "search", placeholder: "Search everything", "aria-label": "Search the wiki", oninput: drawList });
const groupButtons = GROUPS.map((title) => h("button.choice", {
  type: "button", onclick: () => {
    group = title;
    search.value = "";
    drawList();
    list.scrollTop = 0;
  },
}, title));
const list = h("nav.entries", { "aria-label": "Wiki pages" });
const page = h("article");
export const panels = [h("div.wiki", {},
  h("section.card.index", {}, search, h("div.choices", {}, h("div", {}, groupButtons)), list),
  h("section.card.page", {}, h("a.back", { href: "#wiki" }, "← All pages"), page))];

export const seedPage = (plant) => (names.has("item:" + plant.id) ? "item:" + plant.id : "");

const byName = (a, b) => names.get(a).localeCompare(names.get(b), "en", { numeric: true, sensitivity: "base" });

export function build() {
  const add = (id, title, where) => {
    if (names.has(id)) return;
    names.set(id, title);
    if (where) groups[where].push(id);
  };
  for (const plant of [...data.crops, ...data.trees]) {
    plants.set(plant.item, plant);
    prices.set(plant.item, plant.sell);
    add("item:" + plant.item, plant.name, "Crops");
  }
  for (const animal of data.animals) {
    add("animal:" + animal.key, animal.name, "Animals");
    for (const produce of animal.produce) {
      prices.set(produce.id, produce.sell);
      add("item:" + produce.id, produce.name, "Goods");
    }
  }
  for (const recipe of data.recipes) {
    prices.set(recipe.output.id, recipe.sell);
    add("item:" + recipe.output.id, recipe.output.name, "Goods");
  }
  for (const recipe of data.recipes) {
    for (const part of [recipe.input, ...recipe.extra_inputs]) add("item:" + part.id, part.name);
  }
  for (const machine of data.machines) add("machine:" + machine.key, machine.name, "Machines");
  data.upgrades.forEach((upgrade, index) => {
    let title = upgrade.name;
    if (upgrade.affects === "UnderwaterSeeds") title += " (ocean)";
    if ([...names.values()].includes(title)) title += " (building)";
    add("upgrade:" + index, title, "Buildings");
  });
  for (const pages of Object.values(groups)) pages.sort(byName);
  drawList();
}

function drawList() {
  const wanted = search.value.trim();
  // No category is lit while searching, because a search covers all of them.
  GROUPS.forEach((title, index) => groupButtons[index].setAttribute("aria-pressed", String(title === group && !wanted)));
  const found = wanted ? [...names.keys()].filter((id) => matches(names.get(id), wanted)).sort(byName) : groups[group];
  fill(list, found.length ? found.map((id) => h("a.row", {
    href: "#wiki/" + id, "data-key": id, "aria-current": id === current ? "page" : undefined,
  }, pagePicture(id, 24), names.get(id))) : h("p.muted", {}, "Nothing called that."));
}

// Shows a page, or the first one when there is no such page. Returns its title.
export function open(id) {
  const asked = names.has(id);
  current = asked ? id : groups.Crops[0];
  panels[0].classList.toggle("reading", asked); // a phone has room for the list or a page, not both
  const home = GROUPS.find((title) => groups[title].includes(current));
  if (!search.value && asked && home && home !== group) {
    group = home;
    drawList();
  }
  for (const row of list.querySelectorAll("a")) {
    if (row.dataset.key === current) row.setAttribute("aria-current", "page");
    else row.removeAttribute("aria-current");
  }
  const [type, key] = current.split(":");
  const parts = {
    item: () => itemPage(key),
    animal: () => animalPage(data.animals.find((animal) => animal.key === key)),
    machine: () => machinePage(data.machines.find((machine) => machine.key === key)),
    upgrade: () => upgradePage(data.upgrades[key]),
  }[type]();
  fill(page, h("header.title", {}, pagePicture(current, 56), h("h2", {}, names.get(current))), parts);
  return asked ? names.get(current) : "Wiki";
}

// --- Pages. Each gives a list of pieces. ---

function itemPage(id) {
  const plant = plants.get(id);
  const made = data.recipes.filter((recipe) => recipe.output.id === id);
  const mixed = [...plants.values()].filter((other) => other.sources.some((s) => s.mix?.some((part) => part.id === id)));
  return [
    plant && plantFacts(plant),
    made.length && [section("Made from"), h("table.made", {}, h("tbody", {}, byValue(made).map((recipe) => h("tr", {},
      h("td", {}, inputLink(recipe)),
      h("td", {}, pageLink("machine:" + recipe.key), recipe.unconfirmed_machine ? " (no known way to get)" : ""),
      h("td.muted", {}, duration(recipe.hours))))))],
    !plant && itemPipeline(id),
    prices.has(id) && [section("Price by quality"), miniBars(QUALITIES.filter((q) => q in prices.get(id)).map((q) => {
      const text = gold(prices.get(id)[q]);
      return { name: capital(q), value: prices.get(id)[q], text, color: COLORS[q], tip: `${capital(q)}: ${text}` };
    }), 74)],
    wantedBy(id),
    mixed.map((other) => [section("Mixes into seeds for"), h("p", {}, pageLink("item:" + other.item)), h("p", {}, h("a.link", { href: "#unlocks/seeds" }, "How many you need"))]),
  ].flat(4);
}

// Who loves it, and which offerings ask for it.
function wantedBy(id) {
  const { love } = opinions(id, data.gifts);
  const altars = data.offerings.altars.flatMap((altar) => altar.offerings.filter((offering) => offering.items.some((item) => item.id === id))
    .map((offering) => h("a.link", { href: "#offerings/" + altar.key }, `${altar.name}: ${offering.name}`)));
  return [
    love.length > 0 && [section("Loved by"), h("p.fans", {}, love.map((person) =>
      h("a.pic", { href: "#gifts/" + person.key, tip: person.name }, picture("face_" + person.key, 44))))],
    altars.length > 0 && [section("Offerings"), h("p.chips", {}, altars)],
  ];
}

// Animal produce starts at the animal; anything else shows what it can be turned into.
function itemPipeline(id) {
  for (const animal of data.animals) {
    const produce = animal.produce.find((other) => other.id === id);
    if (produce) return produceFlow(animal, produce);
  }
  const uses = data.recipes.filter((recipe) => !recipe.unconfirmed_machine
    && [recipe.input, ...recipe.extra_inputs].some((part) => part.id === id));
  return uses.length > 0 && pipeline({
    item: { icon: id, text: prices.has(id) ? gold(prices.get(id).base) : "", tip: names.get("item:" + id) },
    branches: byValue(uses).map((recipe) => [{
      step: makeStep(recipe),
      part: { icon: recipe.output.id, text: gold(recipe.sell.base), tip: recipe.output.name, page: "item:" + recipe.output.id },
    }]),
  });
}

const produceFlow = (animal, produce) => pipeline({
  start: { icon: "animal_" + animal.key, text: animal.name, tip: animal.name, page: "animal:" + animal.key },
  grow: [animal.days_between_produce === 1 ? "every day" : `every ${animal.days_between_produce}d`],
  item: { icon: produce.id, text: gold(produce.sell.base), tip: produce.name, page: "item:" + produce.id },
  branches: makeBranches(produce.products, "base"),
});

const plantFacts = (plant) => [
  h("p.seasons", {}, SEASONS.map((name, season) =>
    h("span", { class: plant.seasons.includes(season) ? name.toLowerCase() : "no" }, name)),
  plant.rank > 0 ? h("small.muted", {}, "Town rank " + RANKS[plant.rank]) : null),
  pipeline(plantFlow(plant, "base", { seedPage: seedPage(plant) })),
  ...plant.sources.filter((source) => source.mix).flatMap((source) => [section("Mix your own seeds"),
    h("p.chips", {}, source.mix.flatMap((part, index) => [index ? "+" : null,
      names.has("item:" + part.id) ? pageLink("item:" + part.id) : chip(part.id, part.name, part.name, 24)]))]),
];

const animalPage = (animal) => [
  facts([
    ["Price", gold(animal.price) + (animal.animals_per_purchase > 1 ? ` for ${animal.animals_per_purchase}` : "")],
    animal.rank > 0 && ["Town rank", RANKS[animal.rank]],
    ["Home", BUILDINGS[animal.building] ?? animal.building],
    ["Grows up", `${animal.days_to_grow} days`],
    animal.limit !== null && ["Limit", animal.limit],
    animal.outside_only && ["Produces", "outside only"],
  ]),
  ...animal.produce.map((produce) => produceFlow(animal, produce)),
  section("Chance of large produce, by hearts"),
  miniBars(data.largeChance.map((row) => ({
    name: "♥" + row.hearts, value: row.neutral, behind: row.happy, text: `${round(row.happy)}%`, color: SAND,
    tip: `${row.hearts} hearts\nHappy ${round(row.happy)}%\nNeutral ${round(row.neutral)}%\nUnhappy ${round(row.bad)}%`,
  })), 54),
  h("small.muted", {}, "Pale: happy. Dark: neutral."),
];

function machinePage(machine) {
  const building = data.upgrades.findIndex((upgrade) => upgrade.name === machine.name);
  return [
    machine.unconfirmed && h("p.bad", {}, "No known way to get one"),
    machine.unlock && h("p.muted", {}, machine.unlock.replace(" ", " mastery ")),
    machine.craft && materials(machine.craft),
    building >= 0 && h("p", {}, "Built at the Carpenter: ", pageLink("upgrade:" + building)),
    h("table.recipes", {},
      h("thead", {}, h("tr", {}, ["Put in", "Get", "Sells for", "Takes"].map((title) => h("th", { scope: "col" }, title)))),
      h("tbody", {}, byValue(data.recipes.filter((recipe) => recipe.key === machine.key)).map((recipe) => h("tr", {},
        h("td", {}, inputLink(recipe)), h("td", {}, amountLink(recipe.output)),
        h("td", {}, gold(recipe.sell.base)), h("td.muted", {}, duration(recipe.hours)))))),
  ];
}

const upgradePage = (upgrade) => [
  facts([
    ["Sold at", upgrade.shop],
    ["Price", gold(upgrade.price)],
    upgrade.days > 0 && ["Takes", `${upgrade.days} days`],
    "price_override" in upgrade && ["Or maybe", gold(upgrade.price_override)],
  ]),
  upgrade.materials.length > 0 && materials(upgrade.materials),
  upgrade.affects && h("p.muted", {}, "Raises the chance of better quality."),
];

// --- Page pieces ---

const section = (title) => h("h3", {}, title);

const facts = (rows) => h("dl.facts", {}, rows.filter(Boolean).map(([name, value]) =>
  h("div", {}, h("dt", {}, name), h("dd", {}, String(value)))));

// Buildings have no pictures.
const pagePicture = (id, size) =>
  (id.startsWith("upgrade:") ? null : picture(id.replace(/^item:/, "").replace(":", "_"), size));

const pageLink = (id, text = names.get(id)) => h("a.link", { href: "#wiki/" + id }, pagePicture(id, 24), h("span", {}, text));

const amountText = (part) => (part.amount > 1 ? `${part.amount} × ` : "") + part.name;

const amountLink = (part) => pageLink("item:" + part.id, amountText(part));

const inputLink = (recipe) => (recipe.or_input
  ? `${recipe.or_input.amount} organic item`
  : pageLink("item:" + recipe.input.id,
    amountText(recipe.input) + recipe.extra_inputs.map((part) => ` + ${part.amount} ${part.name}`).join("")));

const materials = (parts) => h("p.chips", {}, parts.map((part) =>
  chip(part.id, "×" + part.amount, `${part.amount} ${part.name}`, 36)));

// Dearest first, with recipes nobody can make yet at the end.
const byValue = (recipes) => [...recipes].sort((a, b) =>
  Boolean(a.unconfirmed_machine) - Boolean(b.unconfirmed_machine) || b.sell.base - a.sell.base);
