// Ranching: what each animal earns, and how.
import { change, data, leftOutRow, settings } from "./app.js";
import { barChart, lifeBar, makeBranches, pipeline } from "./drawings.js";
import { RANKS } from "./planner.js";
import { earnings, ranchOf } from "./ranch.js";
import { chip, fill, gold, h, moneyClass, picture, signed } from "./ui.js";

const VIEWS = ["Gold a day", "Profit in a year"];
let results = [];
let picked = "";
let drawnWidth = 0;

const chartBox = h("div.chart-box");
const leftOut = h("div.left-out");
const detail = h("section.card.detail");
const viewButtons = VIEWS.map((name, index) =>
  h("button.choice", { type: "button", onclick: () => change("ranch_view", index) }, name));
export const panels = [
  h("section.card.chart-card", {}, h("div.choices", { tip: "For one animal that is fed and happy", role: "group" },
    h("div", {}, viewButtons)), chartBox, leftOut),
  detail,
];

new ResizeObserver(() => {
  if (chartBox.clientWidth && chartBox.clientWidth !== drawnWidth) drawChart();
}).observe(chartBox);

const shown = () => results.find((result) => result.animal.key === picked) ?? results[0];
const percent = (share) => `${+(share * 100).toFixed(1)}%`;

function drawChart() {
  drawnWidth = chartBox.clientWidth;
  if (!results.length) return fill(chartBox);
  const bars = results.map(({ animal, value, perDay, year }) => ({
    id: animal.key, name: animal.name, value, icon: "animal_" + animal.key,
    tip: `${animal.name}\n${signed(perDay)} a day\n${signed(year)} in the first year`,
  }));
  fill(chartBox, barChart(bars, shown().animal.key, drawnWidth, (key) => {
    picked = key;
    drawChart();
    drawDetail();
    detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }));
}

function drawDetail() {
  if (!results.length) return fill(detail, h("h2", {}, "Tick where your animals come from"));
  const result = shown();
  const { animal, goods, value, cost, rounds } = result;
  const yearly = settings.ranch_view === 1;
  const when = yearly ? " in a year" : " a day";
  const every = animal.days_between_produce;
  const page = "animal:" + animal.key;
  const split = goods.length > 1 && (yearly || every > 1);
  fill(detail,
    h("header.title", {}, picture("animal_" + animal.key, 44), h("h2", {}, animal.name),
      h("strong", { class: moneyClass(value) }, signed(value) + when),
      h("a.more", { href: "#wiki/" + page }, "Wiki")),
    lifeBar(result),
    h("div.flows", {}, goods.map(({ produce, share, sale }) => pipeline({
      start: { icon: "animal_" + animal.key, text: percent(share), tip: `${produce.name}\n${percent(share)} of the time`, page },
      grow: [every === 1 ? "every day" : `every ${every}d`],
      item: { icon: produce.id, text: gold(produce.sell.base), tip: produce.name, page: "item:" + produce.id, chosen: sale.via === "Raw" },
      branches: makeBranches(produce.products, "base", { chosen: sale.via, owned: settings.machines }),
    }))),
    h("div.sum", {}, h("b.badge", { "aria-hidden": "true" }, "Best"),
      split ? h("span.sign", {}, "(") : null,
      goods.map(({ share, sale }, index) => [index ? h("span.sign", {}, "+") : null,
        chip(sale.icon, gold(sale.value) + (share < 1 ? ` × ${percent(share)}` : ""), `${sale.name}\n${gold(sale.value)} each, ${percent(share)} of the time`)]).flat(),
      split ? h("span.sign", {}, ")") : null,
      yearly ? [h("span", { tip: `${rounds} times in the first year, once it has grown up`, role: "img" }, `× ${rounds}`), h("span.sign", {}, "−"),
        chip("animal_" + animal.key, gold(cost), `The price of one ${animal.name.toLowerCase()}`)]
        : every > 1 ? h("span", {}, `÷ ${every} days`) : null,
      h("span.total", {}, h("span.sign", {}, "= "), h("strong", { class: moneyClass(value) }, signed(value)), when)));
}

export function refresh() {
  const large = data.largeChance[settings.hearts].happy / 100;
  const locked = {};
  results = [];
  for (const animal of data.animals) {
    if (!settings.ranches.includes(ranchOf(animal))) continue;
    if (animal.rank > settings.rank) {
      (locked["Rank " + RANKS[animal.rank]] ??= []).push({ item: "animal_" + animal.key, name: animal.name, rank: animal.rank, sources: [] });
    } else {
      const result = earnings(animal, large, settings.machines);
      results.push({ animal, ...result, value: settings.ranch_view ? result.year : result.perDay });
    }
  }
  results.sort((a, b) => b.value - a.value);
  viewButtons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === settings.ranch_view)));
  fill(leftOut, leftOutRow(locked));
  drawChart();
  drawDetail();
}
