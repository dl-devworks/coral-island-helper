// Puts the page together: the tabs, the strip of choices, and moving around with #profits, #wiki/item:... and so on.
import * as advanced from "./advanced.js";
import { change, clamp, isFruit, loadData, loadSettings, onChange, settings } from "./app.js";
import { YEARS } from "./festival.js";
import * as festival from "./festival_tab.js";
import { ANIMAL_MACHINES, MACHINES, QUALITIES, RANKS, SEASONS, machineName } from "./planner.js";
import * as gifts from "./gifts_tab.js";
import * as offerings from "./offerings_tab.js";
import * as profits from "./profits.js";
import { RANCHES, RANCH_MACHINES } from "./ranch.js";
import * as ranching from "./ranching.js";
import { capital, h, picture, startBubble } from "./ui.js";
import * as unlocks from "./unlocks_tab.js";
import * as wiki from "./wiki.js";

const TITLE = "Coral Island Crop Helper";
const TABS = { profits, advanced, ranching, festival, gifts, offerings, unlocks, wiki };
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

// A picture with a tick. `setting` is the list of what is ticked.
function tickBox(setting, value, { tabs, icon, name, tip = name }) {
  const box = h("input", {
    type: "checkbox", onchange: () => {
      const others = settings[setting].filter((other) => other !== value);
      change(setting, box.checked ? [...others, value] : others);
    },
  });
  syncs.push(() => { box.checked = settings[setting].includes(value); });
  return h("label.machine", { "data-in": tabs, "data-tip": tip }, box, picture(icon, 31), h("span.sr", {}, name));
}

const machineBox = (key) => tickBox("machines", key, {
  tabs: [key in MACHINES && "profits advanced", "festival", RANCH_MACHINES.includes(key) && "ranching"].filter(Boolean).join(" "),
  icon: "machine_" + key, name: machineName(key),
  tip: machineName(key) + (key === "Barrel" ? "\nAges what your other machines make" : ""),
});

// Ten hearts to click. Clicking the last full one again takes it away.
function heartBox() {
  const hearts = Array.from({ length: 10 }, (_, index) => h("button", {
    type: "button", "aria-label": index ? `${index + 1} hearts` : "1 heart",
    onclick: () => change("hearts", settings.hearts === index + 1 ? index : index + 1),
  }, "♥"));
  syncs.push(() => hearts.forEach((heart, index) => {
    heart.className = index < settings.hearts ? "on" : "";
    heart.setAttribute("aria-pressed", String(index + 1 === settings.hearts));
  }));
  return h("span.hearts", { "data-tip": "More hearts, more large produce" }, hearts);
}

// Fruit plants always count two seasons, so they don't need this one.
const carryField = field("advanced", "Count harvests", dropdown("carry", ["This season", "Next season too"]));
const strip = h("form.controls", { onsubmit: (event) => event.preventDefault() },
  field("festival", "Year", dropdown("festival_year", YEARS)),
  field("profits advanced gifts offerings", "Season", dropdown("season", SEASONS)),
  field("profits advanced gifts", "Day", dayBox(), "div"),
  field("profits advanced ranching festival unlocks", "Town rank", dropdown("rank", RANKS)),
  field("profits advanced", "Growing", dropdown("kind", ["Farm crops", "Ocean crops", "Fruit plants"])),
  field("advanced", "Tiles", numberBox("tiles")),
  field("advanced", "Gold (0 = no limit)", numberBox("gold")),
  field("advanced", "If all crops are", dropdown("quality", QUALITIES.map(capital))),
  carryField,
  field("ranching", "Hearts", heartBox(), "div"),
  field("ranching", "Animals from", h("span.machines", {}, Object.entries(RANCHES).map(([name, icon]) =>
    tickBox("ranches", name, { icon, name }))), "div"),
  field("profits advanced ranching festival", "Machines I have",
    h("span.machines", {}, Object.keys({ ...MACHINES, ...ANIMAL_MACHINES }).map(machineBox)), "div"));

// --- Moving around ---

let tab = "";
let here = "";
let clicked = false;
const places = new Map(); // address -> how far down it was, for the Back button

function refresh() {
  for (const sync of syncs) sync();
  for (const part of strip.querySelectorAll("[data-in]")) part.hidden = !part.dataset.in.split(" ").includes(tab);
  if (isFruit()) carryField.hidden = true;
  strip.hidden = tab === "wiki" || (tab === "unlocks" && settings.unlock_view === 1); // nothing to choose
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
  let title = capital(tab);
  if (tab === "wiki") {
    title = wiki.open(rest.join("/"));
    tabLinks.wiki.href = here; // come back to the same page later
  } else {
    TABS[tab].open?.(rest.join("/"));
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
