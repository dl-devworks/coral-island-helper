// The Unlocks tab: what each town rank and each skill level brings, and what ocean seeds are mixed from.
import { change, data, settings } from "./app.js";
import { kelpFor, seedMixes } from "./mixes.js";
import { RANKS, SEASONS } from "./planner.js";
import { fill, h, named, number, picture } from "./ui.js";
import { names as pages } from "./wiki.js";

const VIEWS = ["Town rank", "Skills", "Ocean seeds"];
// The most points each part of the island can give, from the game's DA_TownRankConfig.
const SOURCES = [
  { name: "Temple", points: 1605, icon: "place_GoddessBlessing", tip: "Offerings, sacred trees and guardians" },
  { name: "Museum", points: 1410, icon: "any_artifact", tip: "Donations" },
  { name: "Ocean", points: 1210, icon: "skill_Diving", tip: "Clean up trash, heal corals and herd fish" },
  { name: "Attractions", points: 825, icon: "machine_Mill", tip: "Things built for visitors" },
];

const viewButtons = VIEWS.map((name, index) => h("button.choice", { type: "button", onclick: () => change("unlock_view", index) }, name));
const body = h("div.unlocks");
export const panels = [h("section.card.picker", {}, h("div.choices", {}, h("div", {}, viewButtons)), body)];

// A picture that opens its wiki page when there is one.
function thing(id, tip) {
  const page = id.startsWith("animal_") ? "animal:" + id.slice(7) : "item:" + id;
  return pages.has(page) ? h("a.pic", { href: "#wiki/" + page, tip }, picture(id, 42)) : named(id, 42, tip);
}

function rankRows() {
  const all = SOURCES.reduce((sum, source) => sum + source.points, 0);
  return [
    h("div.sources", {}, SOURCES.map(({ name, points, tip }) => h("span", {
      style: { "flex-grow": points }, tip: `${name}: up to ${number(points)} of ${number(all)} points\n${tip}`, role: "img",
    }, h("b", {}, name), h("small", {}, number(points))))),
    data.unlocks.ranks.map(({ points, items }, rank) => {
      if (!rank) return null;
      const state = rank <= settings.rank ? "have" : rank === settings.rank + 1 ? "next" : "";
      const groups = [...new Set(items.map((item) => item.group))];
      return h(`div.rank${state ? "." + state : ""}`, {},
        h("div.letter", { tip: `Rank ${RANKS[rank]}\n${number(points)} town rank points`, role: "img" }, h("b", {}, RANKS[rank]), h("small", {}, state === "have" ? "✓" : number(points))),
        h("div.haul", {}, groups.map((group) => h("span.group", {}, h("small.muted", {}, group),
          items.filter((item) => item.group === group).map((item) => thing(item.id, item.name))))));
    }),
  ];
}

const skillCards = () => [h("div.skills", {}, data.unlocks.skills.map(({ key, name, levels }) => h("article.skill", {},
  h("header", {}, picture(key, 36), h("h3", {}, name)),
  h("div.levels", {}, levels.map((items, index) => items.length > 0 && h("span.group", {},
    h("b.level-mark", { tip: `${name} level ${index + 1}`, role: "img" }, String(index + 1)),
    items.map((item) => thing(item.id, `${item.name}${item.dish ? " (cooking)" : ""}\n${name} level ${index + 1}${item.needs.length ? "\n\n" + item.needs.join("\n") : ""}`))))))))];

// One thing to gather: its picture, how many, and where or when to get it.
function part({ id, name, needed }, label, where, note = "") {
  const tip = `${needed} × ${name}\n${where}${note}`;
  const pic = pages.has("item:" + id) ? h("a.tile", { href: "#wiki/item:" + id, tip }, picture(id, 46), h("b", {}, "×" + needed))
    : h("span.tile", { tip, role: "img" }, picture(id, 46), h("b", {}, "×" + needed));
  return h("div.part-of", {}, pic, h("small", { "aria-hidden": "true" }, label));
}

function seedCards() {
  const { ship, places } = data.unlocks.seeds;
  const all = seedMixes(data.crops, data.unlocks.seeds);
  const isOpen = ({ crop }) => settings.seeds_open.includes(crop.id);
  const left = all.filter((mix) => !isOpen(mix));
  const kelp = Object.entries(kelpFor(all)).map(([id, { name }]) => ({ id, name, needed: kelpFor(left)[id]?.needed ?? 0 }));
  return [
    h("div.kelp", {},
      h("h3", { tip: `The fewest of everything that lets you ship ${ship} of each crop.\nThen the Merfolk store sells its seeds.` }, `Ship ${ship} to unlock each seed`),
      h("div.recipe", {}, kelp.map((one) => part(one, places[one.id][0], places[one.id][1], "\nFor every seed not ticked yet")))),
    h("div.offerings", {}, all.map((mix) => {
      const { crop, mixes, plants, seeds, harvests, parts: [land, sea, weed] } = mix;
      const done = isOpen(mix);
      const seasons = data.crops.find((other) => other.item === land.id).seasons.map((season) => SEASONS[season]);
      const label = done ? "Take the tick away" : "I can buy this one now";
      return h(`article.offering${done ? ".done" : ""}`, {},
        h("header", {}, picture(crop.item, 34), h("h3", {}, crop.name),
          h("button.choice.all", {
            type: "button", "data-key": "seed-" + crop.id, "data-tip": label, "aria-label": `${crop.name}: ${label}`, "aria-pressed": String(done),
            onclick: () => change("seeds_open", done ? settings.seeds_open.filter((id) => id !== crop.id) : [...settings.seeds_open, crop.id]),
          }, "✓")),
        h("div.recipe", {},
          part(land, seasons.map((season) => h("i." + season.toLowerCase(), {}, season)), "Grows in " + seasons.join(" and ").toLowerCase()),
          part(sea, ...places[sea.id]),
          part(weed, ...places[weed.id], weed.unsure ? "\nMaybe not used up: the game's files say 0" : ""),
          h("span.arrow", { "aria-hidden": "true" }),
          part({ id: crop.id, name: crop.name + " seeds", needed: seeds }, "Seeds",
            `${mixes} mixes make 2 each\n${plants} plants × ${harvests} harvest${harvests > 1 ? "s" : ""} = ${plants * harvests}`)));
    })),
  ];
}

export function open(key) {
  if (key === "seeds") settings.unlock_view = 2;
}

export function refresh() {
  viewButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(settings.unlock_view === index)));
  fill(body, ...[rankRows, skillCards, seedCards][settings.unlock_view]().flat());
}
