// The Offerings tab: tick off what you have given, and see what the next offerings open up.
import { change, data, settings } from "./app.js";
import { SEASONS } from "./planner.js";
import { capital, chip, fill, h, matches, named, picture } from "./ui.js";

// A picture for each altar: [offering, item].
const PICTURES = { CropBased: [1, 2], CatchingBased: [0, 0], SpecialityBased: [0, 0], RareBased: [1, 1], DivingBased: [0, 1], HeritageBased: [1, 3] };
let view = 0; // an altar's number, or "season"

const progress = h("section.card.result");
const altarRow = h("div");
const search = h("input", { type: "search", placeholder: "Search items", "aria-label": "Search offering items", oninput: draw });
const about = h("div.chips");
const cards = h("div.offerings");
export const panels = [progress, h("section.card.picker", {}, h("div.choices", {}, altarRow, search), about, cards)];

const keyOf = (offering, item) => `${offering.id}:${item.id}`;
const isGiven = (offering, item) => settings.given.includes(keyOf(offering, item));
const count = (offering) => Math.min(offering.items.filter((item) => isGiven(offering, item)).length, offering.need);
const isDone = (offering) => count(offering) === offering.need;
const doneIn = (altar) => altar.offerings.filter(isDone).length;
const times = (thing) => (thing.amount > 1 ? `${thing.amount} × ` : "") + thing.name;

function toggle(offering, items, on) {
  const keys = items.map((item) => keyOf(offering, item));
  const others = settings.given.filter((key) => !keys.includes(key));
  change("given", on ? [...others, ...keys] : others);
}

function drawProgress() {
  const temple = data.offerings.altars.filter((altar) => altar.temple);
  const all = temple.reduce((sum, altar) => sum + altar.offerings.length, 0);
  const made = temple.reduce((sum, altar) => sum + doneIn(altar), 0);
  const next = data.offerings.milestones.find((place) => place.made > made);
  const x = (number) => `${(number / all) * 100}%`;
  fill(progress,
    h("header.title", {}, h("h2", { tip: `Each temple offering adds ${data.offerings.points[0]} town rank points` }, `${made} of ${all} offerings`),
      next ? chip(next.id, `+${next.made - made}`, `${next.made - made} more for the ${next.name}`, 32) : null),
    h("div.score", {},
      h("div.prizes", {}, data.offerings.milestones.map((place) => {
        const pic = named(place.id, 34, `${place.name}\nOpens after ${place.made} offerings`, place.made <= made ? "won" : "dim");
        pic.style.left = `calc(${x(place.made)} - 17px)`;
        return pic;
      })),
      h("div.meter", {}, h(`i.filled${made === all ? ".win" : ""}`, { style: { width: x(made) } }),
        data.offerings.milestones.map((place) => h("i.mark", { style: { left: x(place.made) } }))),
      h("div.scale", { "aria-hidden": "true" }, data.offerings.milestones.map((place) => h("span", { style: { left: x(place.made) } }, String(place.made))))));
}

function itemTile(offering, item) {
  const on = isGiven(offering, item);
  const about = [
    times(item) + (item.quality ? `, ${item.quality} quality` : ""),
    item.seasons && item.seasons.map((season) => SEASONS[season]).join(", "),
    item.times && capital(item.times.join(", ")),
    item.places && capital(item.places.join(", ")),
  ].filter(Boolean).join("\n");
  return h(`button.tile.give${item.quality ? "." + item.quality : ""}`, {
    type: "button", tip: about, "aria-pressed": String(on), "data-key": keyOf(offering, item), onclick: () => toggle(offering, [item], !on),
  }, picture(item.id, 50),
  item.amount > 1 ? h("b", {}, "×" + item.amount) : null,
  item.seasons ? h("span.dots", {}, item.seasons.map((season) => h("i." + SEASONS[season].toLowerCase()))) : null,
  on ? h("i.given", {}, "✓") : null);
}

function card(offering, items) {
  const done = isDone(offering);
  const { reward } = offering;
  return h(`article.offering${done ? ".done" : ""}`, {},
    h("header", {}, h("h3", {}, offering.name),
      h("span.count", { tip: offering.need < offering.items.length ? `Any ${offering.need} of these ${offering.items.length}` : `All ${offering.need}`, role: "img" }, `${count(offering)}/${offering.need}`),
      h("button.choice.all", {
        type: "button", "data-key": "all-" + offering.id, "aria-pressed": String(done), "data-tip": done ? "Take the ticks away" : "I've done this one", "aria-label": done ? "Take the ticks away" : "I've done this one",
        onclick: () => toggle(offering, offering.items, !done),
      }, "✓")),
    h("div.tiles", {}, items.map((item) => itemTile(offering, item))),
    h("div.reward", {}, h("span.arrow", { "aria-hidden": "true" }), chip(reward.id, reward.amount > 1 ? "×" + reward.amount : "", "Reward: " + times(reward), 34),
      (offering.animals ?? []).map((animal) => named("animal_" + animal, 34, "Unlocks the " + animal.toLowerCase()))));
}

function draw() {
  const { altars } = data.offerings;
  const wanted = search.value.trim();
  const pick = (next) => () => { view = next; search.value = ""; draw(); };
  const season = SEASONS[settings.season];
  fill(altarRow, altars.map((altar, index) => {
    const [offering, item] = PICTURES[altar.key];
    const short = altar.name.replace(" Altar", "");
    return h(`button.choice${doneIn(altar) === altar.offerings.length ? ".done" : ""}`, {
      type: "button", "data-key": "altar-" + altar.key, "aria-label": `${altar.name}, ${doneIn(altar)} of ${altar.offerings.length}`, "data-tip": altar.name,
      "aria-pressed": String(!wanted && view === index), onclick: pick(index),
    }, picture(altar.offerings[offering].items[item].id, 26), h("span", {}, short), h("small", {}, `${doneIn(altar)}/${altar.offerings.length}`));
  }), h(`button.choice.now.${season.toLowerCase()}`, {
    type: "button", "data-key": "altar-season", "data-tip": `Still missing, in season now,\nand gone in other seasons`, "aria-pressed": String(!wanted && view === "season"), onclick: pick("season"),
  }, season + " now"));

  const everywhere = altars.flatMap((altar) => altar.offerings);
  const some = (test) => everywhere.map((offering) => [offering, offering.items.filter((item) => test(item, offering))]).filter(([, items]) => items.length);
  const shown = wanted ? some((item) => matches(item.name, wanted))
    : view === "season" ? some((item, offering) => item.seasons?.includes(settings.season) && !isGiven(offering, item) && !isDone(offering))
      : altars[view].offerings.map((offering) => [offering, offering.items]);
  fill(about, !wanted && view !== "season" && altars[view].opens
    ? h("span.muted", {}, `All ${altars[view].offerings.length}: ${altars[view].opens.replace(/^Unlocks /, "")}`) : null);
  about.hidden = !about.childElementCount;
  fill(cards, shown.length ? shown.map(([offering, items]) => card(offering, items))
    : h("p.muted", {}, wanted ? "No offering needs that." : `Nothing left that needs ${season}.`));
}

export function open(key) {
  const index = data.offerings.altars.findIndex((altar) => altar.key === key);
  if (index >= 0) {
    view = index;
    search.value = "";
  }
}

export function refresh() {
  drawProgress();
  draw();
}
