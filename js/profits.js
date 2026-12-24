// The simple view: one chart, then a picture of how the crop you clicked makes its money.
import { findCrops, horizon, leftOutRow, plantFlow, stripRun, today } from "./app.js";
import { barChart, pipeline, seasonStrip } from "./drawings.js";
import { dayLabel, schedule } from "./planner.js";
import { fill, h, moneyClass, picture, signed } from "./ui.js";
import { seedPage } from "./wiki.js";

let results = [];
let picked = "";
let drawnWidth = 0;

const chartBox = h("div.chart-box");
const leftOut = h("div.left-out");
const detail = h("section.card.detail");
export const panels = [
  h("section.card.chart-card", {}, h("p.muted", {}, "Profit per tile if planted today"), chartBox, leftOut),
  detail,
];

// How many rows the bars take depends on the width, so draw again when it changes.
new ResizeObserver(() => {
  if (chartBox.clientWidth && chartBox.clientWidth !== drawnWidth) drawChart();
}).observe(chartBox);

const shown = () => results.find((result) => result.crop.id === picked) ?? results[0];

function drawChart() {
  drawnWidth = chartBox.clientWidth;
  if (!results.length) return fill(chartBox);
  const bars = results.map(({ crop, perTile }) => ({ id: crop.id, name: crop.name, value: perTile, icon: crop.item }));
  fill(chartBox, barChart(bars, shown().crop.id, drawnWidth, (id) => {
    picked = id;
    drawChart();
    drawDetail();
    detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }));
}

function drawDetail() {
  if (!results.length) return fill(detail, h("h2", {}, `Nothing is ready by ${dayLabel(horizon(false))}`));
  const { crop, sale, run, perTile } = shown();
  fill(detail,
    h("header.title", {}, picture(crop.item, 36), h("h2", {}, crop.name),
      h("strong", { class: moneyClass(perTile) }, `${signed(perTile)} profit`),
      h("a.more", { href: "#wiki/item:" + crop.item }, "Wiki")),
    seasonStrip(stripRun(crop, run.plantings, run.harvests, sale.value, false)),
    pipeline(plantFlow(crop, "base", {
      sold: sale, goods: run.harvests.length * crop.yield, seeds: run.plantings.length, share: crop.area, seedPage: seedPage(crop),
      scope: `per tile by ${dayLabel(horizon(false))}`,
      profit: (value) => schedule(crop, today(), horizon(false), value).profit / crop.area,
    })));
}

export function refresh() {
  const { found, leftOut: rest } = findCrops(false);
  results = found.map(({ crop, sale }) => {
    const run = schedule(crop, today(), horizon(false), sale.value);
    return { crop, sale, run, perTile: run.profit / crop.area };
  }).sort((a, b) => b.perTile - a.perTile);
  fill(leftOut, leftOutRow(rest));
  drawChart();
  drawDetail();
}
