// For a real field: tiles, gold, the best plan, and everything about each crop.
import {
  SORTS, budget, change, findCrops, horizon, leftOutRow, planCrops, plantFlow, quality, settings, stripRun, today,
} from "./app.js";
import { pipeline, seasonStrip, timeline } from "./drawings.js";
import { bestPlan, dayLabel, dayOfSeason, schedule } from "./planner.js";
import { fill, gold, h, moneyClass, picture, signed } from "./ui.js";
import { seedPage } from "./wiki.js";

let results = [];
let plan = { steps: [] };
let picked = ""; // only set by clicking; otherwise the best crop is shown

const banner = h("section.card.plan");
const list = h("div.rows");
const leftOut = h("div.left-out");
const detail = h("section.card.detail");
const sort = h("select", { "aria-label": "Sort by", onchange: () => change("sort", sort.selectedIndex) },
  SORTS.map((text) => h("option", {}, text)));
export const panels = [banner, h("div.columns", {},
  h("section.card.list", {}, h("header.title", {}, h("h3", {}, "Profit from just one crop"), sort), list, leftOut),
  h("div.side", {}, detail))];

const makePlan = (crops) =>
  bestPlan(crops, today(), horizon(true), settings.tiles, budget(), settings.machines, quality());

// Totals for growing one crop.
function evaluate({ crop, sale }) {
  const fits = Math.floor(settings.tiles / crop.area);
  const units = budget() < 0 ? fits : Math.min(fits, Math.floor(budget() / crop.cost));
  let steps = units > 0 ? makePlan([crop]).steps : [];
  if (!steps.length) {
    // It can't make money, so show what a single planting would lose.
    steps = [{ day: today(), units, harvests: schedule(crop, today(), horizon(true), sale.value, false).harvests }];
  }
  const sum = (amount) => steps.reduce((total, step) => total + amount(step), 0);
  return {
    crop, sale, fits, units, steps, harvests: steps.flatMap((step) => step.harvests),
    goods: sum((step) => step.units * step.harvests.length * crop.yield),
    seeds: sum((step) => step.units),
    total: sum((step) => step.units * (step.harvests.length * sale.value * crop.yield - crop.cost)),
  };
}

// The same field if each crop sold for another price.
const totalAt = (crop, value) => evaluate({ crop: { ...crop, products: [], sell: { base: value } }, sale: { value } }).total;

// The crop in the detail panel: the one clicked, or else the best one.
const shown = () => results.find((r) => r.crop.id === picked)
  ?? results.find((r) => r.crop.id === plan.steps[0]?.crop.id) ?? results[0];

function pick(id) {
  picked = id;
  drawList();
  drawDetail();
  detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function drawPlan(rest) {
  plan = makePlan(planCrops());
  if (!plan.steps.length) {
    return fill(banner, h("h2", {}, results.length ? "Nothing you can plant today makes a profit"
      : rest["Needs more gold"] ? "Not enough gold for any seeds"
        : rest["Needs more tiles"] ? "Not enough tiles for anything" : `Nothing is ready by ${dayLabel(horizon(true))}`));
  }
  fill(banner, h("h2", {}, `Best plan: ${gold(plan.profit)} profit`),
    timeline(plan.steps, today(), horizon(true), pick));
}

function drawList() {
  const top = Math.max(1, ...results.map((result) => result.total));
  const extra = [() => "", (r) => ` · day ${dayOfSeason(r.harvests[0])}`, (r) => " · " + gold(r.crop.cost)][settings.sort];
  fill(list, results.map((result) => h("button.row", {
    type: "button", "data-key": "row-" + result.crop.id, "aria-pressed": String(result === shown()),
    onclick: () => pick(result.crop.id),
  }, picture(result.crop.item, 30), h("span.name", {}, result.crop.name + extra(result)),
  h("span.level", {}, h("i", { style: { width: `${(Math.max(result.total, 0) / top) * 100}%` } })),
  h("span", { class: "total " + moneyClass(result.total) }, signed(result.total)))));
}

function drawDetail() {
  const result = shown();
  if (!result) return fill(detail, h("p.muted", {}, "No crops to show."));
  const { crop, sale, steps, goods, seeds, total } = result;
  const first = steps[0].units;
  let tip = `Plant ${first} now for ${gold(first * crop.cost)}`;
  if (seeds > first) tip += `\n${seeds} over all plantings, ${gold(seeds * crop.cost)}`;
  fill(detail,
    h("header.title", {}, picture(crop.item, 40), h("h2", {}, crop.name),
      h("strong", { class: moneyClass(total) }, `${signed(total)} profit`),
      h("a.more", { href: "#wiki/item:" + crop.item }, "Wiki")),
    seasonStrip(stripRun(crop, steps.map((step) => step.day), result.harvests, sale.value, true)),
    pipeline(plantFlow(crop, quality(), {
      sold: sale, goods, seeds, seedTip: tip, seedPage: seedPage(crop),
      scope: `from ${settings.tiles} tile${settings.tiles > 1 ? "s" : ""} by ${dayLabel(horizon(true))}`,
      profit: (value) => totalAt(crop, value),
    })));
}

export function refresh() {
  const { found, leftOut: rest } = findCrops(true);
  results = [];
  for (const result of found.map(evaluate)) {
    if (result.fits === 0) (rest["Needs more tiles"] ??= []).push(result.crop);
    else if (result.units === 0) (rest["Needs more gold"] ??= []).push(result.crop);
    else results.push(result);
  }
  results.sort((a, b) => (settings.sort === 1 && a.harvests[0] - b.harvests[0])
    || (settings.sort === 2 && a.crop.cost - b.crop.cost) || b.total - a.total);
  sort.selectedIndex = settings.sort;
  fill(leftOut, leftOutRow(rest));
  drawPlan(rest);
  drawList();
  drawDetail();
}
