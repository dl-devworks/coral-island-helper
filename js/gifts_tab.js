// The Gifts tab: pick a face to see what they love, or a gift to see who loves it.
import { data, today } from "./app.js";
import { daysUntil, opinions } from "./gifts.js";
import { SEASONS } from "./planner.js";
import { fill, h, matches, picture } from "./ui.js";
import { names as pages } from "./wiki.js";

const EVERYONE = "everyone";
let chosen = ""; // a villager's key; empty means whoever has the next birthday
let gift = ""; // when set, only this gift is shown
let order = "birthday";
let single = false;

const search = h("input", {
  type: "search", placeholder: "Search people or gifts", "aria-label": "Search people or gifts",
  oninput: () => { gift = ""; drawList(); },
});
const sorts = { birthday: "Next birthday", name: "Name" };
const sortButtons = Object.entries(sorts).map(([key, text]) => h("button.choice", { type: "button", onclick: () => { order = key; drawList(); } }, text));
const singles = h("button.choice", { type: "button", "data-tip": "Only people you can marry", "aria-label": "Only people you can marry", onclick: () => { single = !single; drawList(); } }, h("b.love-mark", {}, "♥"));
const found = h("div.gift-rows");
const faces = h("div.faces");
const list = h("section.card.picker", {}, h("div.choices", {}, h("div", {}, sortButtons, singles), search), found, faces);
const detail = h("section.card.detail");
export const panels = [h("div.columns.gifts", {}, list, h("div.side", {}, detail))];

const nameOf = (id) => data.gifts.names[id];
const until = (person) => (person.birthday ? daysUntil(person.birthday, today()) : 999);
const inDays = (days) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);
const byBirthday = (a, b) => until(a) - until(b) || a.name.localeCompare(b.name);
const soonest = () => [...data.gifts.villagers].sort(byBirthday)[0];

const day = ({ birthday: [season, date] }) => h(`span.pill.${SEASONS[season].toLowerCase()}`, {}, `${SEASONS[season]} ${date}`);

function choose(key) {
  chosen = key;
  refresh();
  if (detail.getBoundingClientRect().top < 0) detail.scrollIntoView({ block: "start", behavior: "smooth" });
}

function showGift(id) {
  gift = id;
  search.value = nameOf(id);
  drawList();
  const top = list.getBoundingClientRect().top;
  if (top < 0 || top > innerHeight - 160) list.scrollIntoView({ block: "start", behavior: "smooth" });
}

const face = (person) => h("button.face", {
  type: "button", "data-key": person.key, "aria-pressed": String(person.key === current()), onclick: () => choose(person.key),
}, picture(person.key === EVERYONE ? person.love[0] : "face_" + person.key, 56), h("b", {}, person.name), person.birthday ? day(person) : null);

const smallFace = (person) => h("button.pic", {
  type: "button", tip: person.name, "data-key": "small-" + person.key, onclick: () => choose(person.key),
}, picture("face_" + person.key, 40));

const tile = (id, kind) => h(`button.tile.gift.${kind}`, {
  type: "button", tip: nameOf(id), "data-key": "gift-" + id, onclick: () => showGift(id),
}, picture(id, 50));

const everyone = () => ({ key: EVERYONE, name: "Everyone", ...data.gifts.everyone });
const current = () => chosen || soonest().key;

function drawList() {
  const wanted = search.value.trim();
  Object.keys(sorts).forEach((key, index) => sortButtons[index].setAttribute("aria-pressed", String(key === order)));
  singles.setAttribute("aria-pressed", String(single));
  const people = data.gifts.villagers.filter((person) => (!wanted || (!gift && matches(person.name, wanted))) && (!single || person.dateable));
  if (order === "birthday") people.sort(byBirthday);
  if (!wanted && !single) people.unshift(everyone());
  const gifts = gift ? [gift] : wanted ? Object.keys(data.gifts.names).filter((id) => matches(nameOf(id), wanted)) : [];
  const rows = gifts.map((id) => ({ id, ...opinions(id, data.gifts) }))
    .filter((row) => gift || row.love.length || row.like.length)
    .sort((a, b) => b.love.length - a.love.length || b.like.length - a.like.length).slice(0, 12);
  fill(found, rows.map(giftRow));
  fill(faces, people.length || rows.length ? people.map(face) : h("p.muted", {}, "Nobody and nothing called that."));
}

// A gift, then the faces of who loves, likes and dislikes it.
function giftRow({ id, love, like, dislike, hate }) {
  const group = (kind, mark, tip, people) => people.length > 0 && h(`span.fans.${kind}`, {}, h("i", { tip, role: "img" }, mark), people.map(smallFace));
  const bad = [...hate, ...dislike];
  return h("div.gift-row", {},
    h("div.gift-name", {}, picture(id, 44), h("b", {}, nameOf(id)), pages.has("item:" + id) ? h("a.more", { href: "#wiki/item:" + id }, "Wiki") : null),
    h("div.fan-list", {}, group("love", "♥", "Love it", love), group("like", "☺", "Like it", like), group("hate", "✕", "Don't give it to them", bad),
      love.length + like.length + bad.length ? null : h("span.muted", {}, "Nobody feels strongly about it")));
}

function drawDetail() {
  const key = current();
  const person = key === EVERYONE ? everyone() : data.gifts.villagers.find((other) => other.key === key);
  const row = (kind, mark, title, gifts) => gifts.length > 0 && h(`div.feels.${kind}`, {},
    h("h3", {}, h("i", { "aria-hidden": "true" }, mark), title), h("div.tiles", {}, gifts.map((id) => tile(id, kind))));
  fill(detail,
    h("header.title", {}, picture(key === EVERYONE ? person.love[0] : "face_" + key, 72),
      h("h2", {}, person.name),
      person.dateable ? h("span.love-mark", { tip: "You can marry them", role: "img" }, "♥") : null,
      person.birthday ? h("span.when", { tip: "Birthday", role: "img" }, day(person), inDays(until(person))) : null,
      key === EVERYONE ? h("small.muted", {}, "Unless they say otherwise") : null),
    row("love", "♥", "Loves", person.love), row("like", "☺", "Likes", person.like), row("hate", "✕", "Avoid", [...person.hate, ...person.dislike]));
}

export function open(key) {
  if (key && (key === EVERYONE || data.gifts.villagers.some((person) => person.key === key))) chosen = key;
}

export function refresh() {
  drawList();
  drawDetail();
}
