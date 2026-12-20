// Puts the page together: the tabs, the strip of choices, and moving around with #profits, #wiki/item:... and so on.
import * as advanced from "./advanced.js";
import { change, clamp, isFruit, loadData, loadSettings, onChange, settings } from "./app.js";
import { YEARS } from "./festival.js";
import * as festival from "./festival_tab.js";
import { ANIMAL_MACHINES, MACHINES, QUALITIES, RANKS, SEASONS, machineName } from "./planner.js";
import * as profits from "./profits.js";
import { capital, h, picture, startBubble } from "./ui.js";
import * as wiki from "./wiki.js";

const TITLE = "Coral Island Crop Helper";
const TABS = { profits, advanced, festival, wiki };
const main = document.querySelector("main");
const tabLinks = Object.fromEntries([...document.querySelectorAll("nav.tabs a")].map((link) => [link.dataset.tab, link]));
const syncs = []; // each makes one control show the current setting

// --- The strip of choices. Each field says which tabs it is for. ---

const field = (tabs, title, control, tag = "label") =>
  h(tag, { class: "field", "data-in": tabs, role: tag === "div" ? "group" : undefined, "aria-label": tag === "div" ? title : undefined },
    h("span", {}, title), control);

function dropdown(key, options) {
  const box = h("select", { onchange: () => change(key, box.selectedIndex) }, options.map((option) => h("option", {}, option)));
  syncs.push(() => { box.selectedIndex = settings[key]; });
  return box;
}

function numberBox(key) {
  const box = h("input", {
    type: "text", inputmode: "numeric", pattern: "[0-9]*", autocomplete: "off", class: key,
    onfocus: () => box.select(),
    oninput: () => {
      const typed = box.value.replace(/\D/g, "");
      if (typed) change(key, clamp(key, Number(typed)));
    },
    onblur: () => { box.value = settings[key]; },
    onkeydown: (event) => {
      const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      change(key, key === "day" ? settings.day + step : clamp(key, settings[key] + step));
    },
  });
  // Don't rewrite the number while it is being typed, unless something else changed it.
  syncs.push(() => {
    if (document.activeElement !== box || Number(box.value.replace(/\D/g, "")) !== settings[key]) box.value = settings[key];
  });
  return box;
}

// The arrows may step past day 28 into the next season; typing a number that big just means 28.
function dayBox() {
  const arrow = (text, label, step) =>
    h("button", { type: "button", "aria-label": label, onclick: () => change("day", settings.day + step) }, text);
  return h("span.day-box", {}, arrow("−", "Day before", -1), numberBox("day"), arrow("+", "Day after", 1));
}

function machineBox(key) {
  const box = h("input", {
    type: "checkbox", onchange: () => {
      const others = settings.machines.filter((other) => other !== key);
      change("machines", box.checked ? [...others, key] : others);
    },
  });
  syncs.push(() => { box.checked = settings.machines.includes(key); });
  return h("label.machine", {
    "data-in": key in ANIMAL_MACHINES ? "festival" : undefined,
    "data-tip": machineName(key) + (key === "Barrel" ? "\nAges what your other machines make" : ""),
  }, box, picture("machine_" + key, 31), h("span.sr", {}, machineName(key)));
}

// Fruit plants always count two seasons, so they don't need this one.
const carryField = field("advanced", "Count harvests", dropdown("carry", ["This season", "Next season too"]));
const strip = h("form.controls", { onsubmit: (event) => event.preventDefault() },
  field("festival", "Year", dropdown("festival_year", YEARS)),
  field("profits advanced", "Season", dropdown("season", SEASONS)),
  field("profits advanced", "Day", dayBox(), "div"),
  field("profits advanced festival", "Town rank", dropdown("rank", RANKS)),
  field("profits advanced", "Growing", dropdown("kind", ["Farm crops", "Ocean crops", "Fruit plants"])),
  field("advanced", "Tiles", numberBox("tiles")),
  field("advanced", "Gold (0 = no limit)", numberBox("gold")),
  field("advanced", "If all crops are", dropdown("quality", QUALITIES.map(capital))),
  carryField,
  field("profits advanced festival", "Machines I have",
    h("span.machines", {}, Object.keys({ ...MACHINES, ...ANIMAL_MACHINES }).map(machineBox)), "div"),
  h("div.field.actions", { "data-in": "festival" }, festival.buttons));

// --- Moving around ---

let tab = "";
let here = "";
let clicked = false;
const places = new Map(); // address -> how far down it was, for the Back button

function refresh() {
  for (const sync of syncs) sync();
  for (const part of strip.querySelectorAll("[data-in]")) part.hidden = !part.dataset.in.split(" ").includes(tab);
  if (isFruit()) carryField.hidden = true;
  TABS[tab].refresh?.();
}

function go() {
  const [name, ...rest] = decodeURIComponent(location.hash.slice(1)).split("/");
  tab = name in TABS ? name : "profits";
  here = location.hash;
  document.body.dataset.tab = tab;
  for (const [key, link] of Object.entries(tabLinks)) {
    if (key === tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const [key, { panels }] of Object.entries(TABS)) {
    for (const panel of panels) panel.hidden = key !== tab;
  }
  strip.hidden = tab === "wiki";
  let title = capital(tab);
  if (tab === "wiki") {
    title = wiki.open(rest.join("/"));
    tabLinks.wiki.href = here; // come back to the same page later
  }
  document.title = here ? `${title} - ${TITLE}` : TITLE;
  refresh();
  scrollTo(0, clicked ? 0 : places.get(here) ?? 0);
  clicked = false;
}

document.addEventListener("click", (event) => {
  if (event.target.closest?.("a[href^='#']")) clicked = true;
});
addEventListener("scroll", () => places.set(here, scrollY), { passive: true });
addEventListener("hashchange", go);
// A picture that can't be loaded leaves its space empty.
addEventListener("error", (event) => {
  if (event.target instanceof HTMLImageElement) event.target.style.visibility = "hidden";
}, true);

history.scrollRestoration = "manual";
loadSettings();
try {
  await loadData();
  wiki.build();
  main.replaceChildren(strip, ...Object.values(TABS).flatMap(({ panels }) => panels));
  onChange(refresh);
  startBubble();
  go();
} catch (error) {
  console.error(error);
  main.replaceChildren(h("section.card", {}, h("h2", {}, "The game data didn't load"),
    h("p", {}, "Check your connection, then reload the page.")));
}
