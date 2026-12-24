// The Unlocks tab: what each town rank and each skill level brings.
import { change, data, settings } from "./app.js";
import { RANKS } from "./planner.js";
import { fill, h, named, number, picture } from "./ui.js";
import { names as pages } from "./wiki.js";

const VIEWS = ["Town rank", "Skills"];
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

const skillCards = () => h("div.skills", {}, data.unlocks.skills.map(({ key, name, levels }) => h("article.skill", {},
  h("header", {}, picture(key, 36), h("h3", {}, name)),
  h("div.levels", {}, levels.map((items, index) => items.length > 0 && h("span.group", {},
    h("b.level-mark", { tip: `${name} level ${index + 1}`, role: "img" }, String(index + 1)),
    items.map((item) => thing(item.id, `${item.name}${item.dish ? " (cooking)" : ""}\n${name} level ${index + 1}${item.needs.length ? "\n\n" + item.needs.join("\n") : ""}`))))))));

export function refresh() {
  viewButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(settings.unlock_view === index)));
  fill(body, settings.unlock_view === 1 ? skillCards() : rankRows().flat());
}
