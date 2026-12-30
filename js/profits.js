// The simple view: one chart, then a picture of how the crop you clicked makes its money.
import { change, findCrops, horizon, leftOutRow, plantFlow, settings, stripRun, today } from "./app.js";
import { barChart, pipeline, seasonStrip } from "./drawings.js";
import { VIEWS, dayLabel, earn, ways } from "./planner.js";
import { fill, h, moneyClass, picture, signed } from "./ui.js";
import { seedPage } from "./wiki.js";

const BASE = 0;
const DAILY = 2;
const TIPS = [
  "One plant, planted once",
  "One tile, replanted until the season ends",
  "One tile, shared over every day it takes\nto grow it all and make it in your machines",
];
let results = [];
let picked = "";
let drawnWidth = 0;

const chartBox = h("div.chart-box");
const leftOut = h("div.left-out");
const detail = h("section.card.detail");
const viewButtons = VIEWS.map((name, index) =>
  h("button.choice", { type: "button", tip: `${name}\n${TIPS[index]}`, onclick: () => change("profit_view", index) }, name));
export const panels = [
  h("section.card.chart-card", {}, h("div.choices", { role: "group", "aria-label": "Profit" },
    h("div", {}, viewButtons), h("span.muted", {}, "Profit if planted today")), chartBox, leftOut),
  detail,
];

// How many rows the bars take depends on the width, so draw again when it changes.
new ResizeObserver(() => {
  if (chartBox.clientWidth && chartBox.clientWidth !== drawnWidth) drawChart();
}).observe(chartBox);

const shown = () => results.find((result) => result.crop.id === picked) ?? results[0];
const daily = () => settings.profit_view === DAILY;
const inWords = (value) => signed(value, daily()) + (daily() ? " a day" : " profit");
const earnings = (crop, way) => earn(crop, today(), horizon(false), way, settings.profit_view);

function drawChart() {
  drawnWidth = chartBox.clientWidth;
  if (!results.length) return fill(chartBox);
  const bars = results.map(({ crop, value }) => ({ id: crop.id, name: crop.name, value, icon: crop.item, tip: `${crop.name}\n${inWords(value)}` }));
  fill(chartBox, barChart(bars, shown().crop.id, drawnWidth, (id) => {
    picked = id;
    drawChart();
    drawDetail();
    detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, daily()));
}

function drawDetail() {
  if (!results.length) return fill(detail, h("h2", {}, `Nothing is ready by ${dayLabel(horizon(false))}`));
  const { crop, sale, run, value, growing, making } = shown();
  const base = settings.profit_view === BASE;
  fill(detail,
    h("header.title", {}, picture(crop.item, 36), h("h2", {}, crop.name),
      h("strong", { class: moneyClass(value) }, inWords(value)),
      h("a.more", { href: "#wiki/item:" + crop.item }, "Wiki")),
    seasonStrip(stripRun(crop, run.plantings, run.harvests, sale.value, false)),
    pipeline(plantFlow(crop, "base", {
      sold: sale, goods: run.harvests.length * crop.yield, seeds: run.plantings.length, seedPage: seedPage(crop),
      share: base ? 1 : crop.area, days: daily() ? { growing, making } : undefined,
      scope: base ? "from one plant" : daily() ? "a day per tile" : `per tile by ${dayLabel(horizon(false))}`,
      profit: (price, hours) => earnings(crop, { value: price, hours }).value,
    })));
}

export function refresh() {
  const { found, leftOut: rest } = findCrops(false);
  results = found.map(({ crop, sale }) => {
    // The highest price isn't always the most per day, since the finest things take longest to make.
    const some = daily() ? ways(crop, settings.machines) : [sale];
    return some.map((way) => ({ crop, sale: way, ...earnings(crop, way) }))
      .reduce((best, one) => (one.value > best.value ? one : best));
  }).sort((a, b) => b.value - a.value);
  viewButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === settings.profit_view)));
  fill(leftOut, leftOutRow(rest));
  drawChart();
  drawDetail();
}
