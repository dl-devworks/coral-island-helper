// The pictures that explain the numbers: bar chart, season strip, pipeline, plan and score bar.
import { MOST_POINTS, PRIZES, prize } from "./festival.js";
import { SEASON_DAYS, dayLabel, dayOfSeason } from "./planner.js";
import { YEAR } from "./ranch.js";
import { chip, duration, gold, h, moneyClass, named, number, picture, signed } from "./ui.js";

const percent = (part) => `${+(part * 100).toFixed(3)}%`;
const seasonStart = (day) => Math.floor(day / SEASON_DAYS) * SEASON_DAYS;

// --- Bar chart ---

const AXIS = 52;
const MIN_SLOT = 38;

function tickStep(rough) {
  const base = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  return base * ([1, 2, 5].find((nice) => base * nice >= rough) ?? 10);
}

// Bars are {id, name, value, icon, tip}; `fine` shows decimals on small ones. When the pictures would get too small they carry on in another row.
// Every row has the same scale, so bars can be compared, but a row is only as tall as its tallest bar.
export function barChart(bars, selected, width, pick, fine = false) {
  const axis = width >= 500 ? AXIS : 0;
  const rows = Math.min(Math.max(Math.ceil((bars.length * MIN_SLOT) / Math.max(width - axis, 1)), 1), bars.length || 1);
  const perRow = Math.ceil(bars.length / rows);
  const high = Math.max(1, ...bars.map((bar) => bar.value));
  const least = Math.min(0, ...bars.map((bar) => bar.value));
  const step = tickStep((high - least) / (rows === 1 ? 6 : 3));
  const low = Math.floor(least / step) * step;

  // Big numbers don't fit over thin bars, so they become 37k. The tip has the exact one.
  const thin = Math.max(high, -low) >= 10000 && (width - axis) / perRow < 54;
  const short = (value) => (thin && Math.abs(value) >= 1000 ? `${+(value / 1000).toFixed(1)}k` : number(value, fine));

  const drawRow = (some) => {
    const top = Math.max(1, (high - low) * 0.05, ...some.map((bar) => bar.value));
    const base = some.some((bar) => bar.value < 0) ? low : 0;
    const up = (value) => percent((value - base) / (top - base));
    const ticks = [];
    for (let tick = base; tick <= top; tick += step) ticks.push(tick);
    return h("div.chart-row", { style: { "--share": String((top - base) / (high - low)) } },
      h("div.ticks", { "aria-hidden": "true" }, ticks.map((tick) =>
        h(`i${tick === 0 ? ".zero" : ""}`, { style: { bottom: up(tick) } }, axis ? h("span", {}, number(tick)) : null))),
      h("div.bars", { style: { "grid-template-columns": `repeat(${perRow}, minmax(0, 90px))` } },
        some.map((bar) => h("button.bar", {
          type: "button", "data-key": "bar-" + bar.id, "aria-pressed": String(bar.id === selected),
          tip: bar.tip ?? `${bar.name}\n${signed(bar.value)} profit`, onclick: () => pick(bar.id),
        },
        h("span.plot", {},
          h(`i.fill${bar.value < 0 ? ".loss" : ""}`, {
            style: { bottom: up(Math.min(bar.value, 0)), height: percent(Math.abs(bar.value) / (top - base)) },
          }),
          h("b", { style: { bottom: up(Math.max(bar.value, 0)) } }, short(bar.value))),
        picture(bar.icon, 46)))));
  };
  return h(`div.chart${rows > 1 ? ".rows" : ""}${axis ? "" : ".bare"}`, {},
    Array.from({ length: rows }, (_, row) => drawRow(bars.slice(row * perRow, (row + 1) * perRow))));
}

// --- Season strip ---

// The days of a season as squares, with pictures on the days you plant and harvest.
export function seasonStrip({ today, until, plantings, harvests, last, seed, crop }) {
  const strip = h("div.strip", { role: "list", "aria-label": "Planting and harvest days" });
  for (let first = seasonStart(today); first <= until; first += SEASON_DAYS) {
    const season = h("div.season", { role: "presentation" });
    for (let day = first; day < first + SEASON_DAYS; day++) {
      const plant = plantings.includes(day);
      const harvest = harvests.includes(day);
      const tip = [dayLabel(day), harvest && "Harvest", plant && "Plant", day === last && "Last day worth planting"];
      const classes = ["square", plant && "plant", harvest && "harvest", day < today && "past", day === last && "last"];
      season.append(h("span", {
        role: "listitem", tip: tip.filter(Boolean).join("\n"), class: classes.filter(Boolean).join(" "),
      }, plant || harvest ? picture(harvest ? crop : seed, 26) : String(dayOfSeason(day))));
    }
    strip.append(season);
  }
  return strip;
}

// --- Pipeline: seed -> crop -> machine -> product -> barrel -> aged product ---

// A part is {icon, text, sub, tone, tip, page, chosen}; `page` is the wiki page it opens.
export const withProfit = (part, amount, scope, fine = false) => ({
  ...part, sub: amount < 1e6 ? signed(amount, fine) : `+${(amount / 1e6).toFixed(2)}M`, tone: moneyClass(amount),
  tip: `${part.tip}${part.chosen ? "\nBest with the machines you ticked" : ""}\n${signed(amount, fine)} profit ${scope}`,
});

export function makeStep({ key, machine, hours }, owned) {
  const missing = owned !== undefined && !owned.includes(key);
  return {
    icon: "machine_" + key, text: duration(hours), page: "machine:" + key, missing,
    tip: `${machine}, ${duration(hours)}${missing ? "\nYou haven't ticked this machine" : ""}`,
  };
}

// The branches for an item's products, each a list of {step, part}. `profit` turns a product's value
// and machine hours into a small second line. A branch fades from the first machine that isn't in `owned`, if given.
export function makeBranches(products, quality, { chosen, profit, scope, fine, owned } = {}) {
  const leg = (product, step) => {
    const value = product.sell[quality] ?? product.sell.base;
    const part = {
      icon: product.id, text: gold(value), page: "item:" + product.id,
      tip: (product.amount > 1 ? `${product.amount} × ` : "") + product.name,
      chosen: `${product.name} (${product.machine})` === chosen,
    };
    return { step: makeStep(step, owned), part: profit ? withProfit(part, profit(value, product.hours), scope, fine) : part };
  };
  return products.filter((product) => !product.aged).map((product) => [
    leg(product, product.steps[0]),
    ...products.filter((aged) => aged.aged && aged.steps[0].key === product.steps[0].key)
      .map((aged) => leg(aged, aged.steps[1])),
  ]);
}

const wikiSpot = (className, part, ...children) => h(part.page ? "a" : "span", {
  class: className, href: part.page ? "#wiki/" + part.page : undefined, role: part.page ? undefined : "img",
  tip: part.tip, "aria-label": [part.tip.replaceAll("\n", ", "), part.text].join(", "),
}, ...children);

const drawPart = (part) => wikiSpot(
  `part${part.chosen ? " chosen" : ""}${part.text.length > 7 ? " tight" : ""}`, part, picture(part.icon, 34),
  h("span", {}, part.text, part.sub ? h("small", { class: part.tone }, part.sub) : null),
  part.chosen ? h("b.badge", {}, "Best") : null);

const arrow = () => h("i.arrow");

// Where the best profit comes from: goods sold - seeds bought = profit, perhaps split over tiles and days.
function drawSum({ goods, seeds, share, days, total, scope }) {
  const bracket = (sign) => (share > 1 || days ? h("span.sign", {}, sign) : null);
  const some = (count) => `${count} day${count === 1 ? "" : "s"}`;
  const amount = signed(total, Boolean(days));
  return h("div.sum", {}, h("b.badge", { "aria-hidden": "true" }, "Best"), bracket("("),
    chip(goods.icon, goods.text, goods.tip), h("span.sign", {}, "−"), chip(seeds.icon, seeds.text, seeds.tip),
    bracket(")"), share > 1 ? h("span", { tip: `This plant covers ${share} tiles`, role: "img" }, `÷ ${share} tiles`) : null,
    days ? h("span", { tip: `${some(days.growing)} growing${days.making ? `\n${some(days.making)} in the machines` : ""}`, role: "img" },
      `÷ ${some(days.growing + days.making)}`) : null,
    h("span.total", {}, h("span.sign", {}, "= "), h("strong", { class: moneyClass(total), tip: `${amount} profit ${scope}` }, amount),
      days ? " a day" : null));
}

// {start, grow, item, branches, sum}. `grow` is up to two short texts for the first arrow.
export function pipeline({ start, grow, item, branches, sum }) {
  return h("div.pipe-box", {}, h(`div.pipe${branches.length ? ".has" : ""}`, {},
    h("div.root", {},
      start ? [drawPart(start), h("span.grow", {}, h("small", {}, grow[0]), arrow(), h("small", {}, grow[1] ?? ""))] : null,
      drawPart(item)),
    branches.length ? h("div.branches", {}, branches.map((legs) => {
      let off = false;
      return h("div.branch", {}, legs.map(({ step, part }, index) => {
        off ||= step.missing;
        return h(`div.leg${index ? ".aged" : ""}${off ? ".off" : ""}`, {},
          h("i.stub"), wikiSpot("step", step, picture(step.icon, 32), h("span", {}, step.text), h("i.line")),
          arrow(), drawPart(part));
      }));
    })) : null), sum ? drawSum(sum) : null);
}

// --- The best plan, as blocks along the days ---

const SHADES = ["#f0d698", "#bfdcae", "#f3c3a4", "#c5d9ea"];

export function timeline(steps, today, until, pick) {
  const first = seasonStart(today);
  const span = until - first + 1;
  const x = (day) => (day - first) / span;
  const shades = new Map();
  const track = h("div.track", {}, today > first ? h("i.gone", { style: { width: percent(x(today)) } }) : null);
  for (const step of steps) {
    if (!shades.has(step.crop.id)) shades.set(step.crop.id, SHADES[shades.size % SHADES.length]);
    const last = step.harvests.at(-1);
    const range = step.harvests.length === 1 ? `${dayLabel(last)}: harvest`
      : `${step.harvests.length} harvests, ${dayLabel(step.harvests[0])} to ${dayLabel(last)}`;
    // From the planting day up to the last harvest, where the next planting takes over.
    track.append(h("button.block", {
      type: "button", "data-key": "block-" + step.day, onclick: () => pick(step.crop.id),
      tip: `${dayLabel(step.day)}: plant ${step.units} ${step.crop.name}\n${range}`,
      style: {
        left: percent(x(step.day)), width: `calc(${percent(x(last) - x(step.day))} - 2px)`,
        background: shades.get(step.crop.id),
      },
    }, picture(step.crop.item, 32), h("span", {}, "×" + step.units),
    step.harvests.map((day) => h("i.dot", { style: { left: percent((day - step.day) / (last - step.day)) } }))));
  }
  const labels = h("div.days", { "aria-hidden": "true" });
  for (let day = first; day <= until; day++) {
    const place = dayOfSeason(day);
    if ((place !== 1 && place % 7) || (place === SEASON_DAYS && day !== until)) continue; // no room beside the next season
    labels.append(h(`span${place === 1 ? ".start" : ""}${day === until ? ".end" : ""}`,
      { style: { left: percent(x(day)) } }, place === 1 ? dayLabel(day) : String(place)));
  }
  return h(`div.timeline${span > SEASON_DAYS ? ".long" : ""}`, {}, track, labels);
}

// --- An animal's first year: growing up, paying back its price, then profit ---

export function lifeBar({ animal, cost, year, paidBack }) {
  const x = (day) => percent(Math.min(day / YEAR, 1));
  const grown = animal.days_to_grow;
  const part = (kind, from, until, text, tip) => h(`span.life.${kind}`, {
    style: { left: x(from), width: `calc(${x(until - from)} - 2px)` }, tip, role: "img",
  }, kind === "young" ? picture("animal_" + animal.key, 28) : h("b", {}, text));
  // Labels under the bar: the price, then the days that have room beside it even on a phone.
  const price = "−" + gold(cost);
  const room = 4 + price.length * 2.6;
  const labels = [h("span", { style: { left: 0 } }, price)];
  if (grown >= room && paidBack - grown >= 12) labels.push(h("span", { style: { left: x(grown) } }, `${grown}d`));
  if (paidBack >= room && paidBack <= YEAR - 26) labels.push(h("span", { style: { left: x(paidBack) } }, `${paidBack}d`));
  labels.push(h("span.end", {}, paidBack > YEAR - 26 && paidBack <= YEAR ? `${paidBack}d` : "1 year"));
  return h("div.timeline", {},
    h("div.track", {},
      part("young", 0, grown, "", `Grows up in ${grown} days`),
      part("owed", grown, Math.min(paidBack, YEAR), "", `Costs ${gold(cost)}\nPaid back on day ${paidBack}\n${signed(year)} after a year`),
      year < 0 ? h("b.short", { "aria-hidden": "true" }, signed(year)) : null,
      paidBack < YEAR ? part("earns", paidBack, YEAR, signed(year), `${signed(year)} profit in the first year`) : null),
    h("div.days.year", { "aria-hidden": "true" }, labels));
}

// --- Small bars for a wiki page ---

// Bars are {name, value, text, color, tip}; `behind` is an optional paler bar.
export function miniBars(bars, slot) {
  const high = Math.max(1, ...bars.flatMap((bar) => [bar.value, bar.behind ?? 0]));
  return h("div.mini", { style: { "max-width": `${slot * bars.length}px` } }, bars.map((bar) =>
    h("div.mini-bar", { tip: bar.tip, role: "img" },
      h("span.mini-plot", { style: { "--color": bar.color } },
        bar.behind ? h("i.behind", { style: { height: percent(bar.behind / high) } }) : null,
        h("i", { style: { height: percent(bar.value / high) } }),
        h("b", { style: { bottom: percent(Math.max(bar.value, bar.behind ?? 0) / high) } }, bar.text)),
      h("small", {}, bar.name))));
}

// --- Festival score ---

export function scoreBar(total, rival) {
  const x = (points) => ({ left: percent(points / MOST_POINTS) });
  const won = total > 0 ? prize(total) : null;
  return h("div.score", {},
    h("div.prizes", {}, PRIZES.map((step) => {
      const node = named(step.icon, 34, `${step.name}\n${step.points} points`,
        step === won ? "won" : total > 0 && total >= step.points ? "" : "dim");
      node.style.left = x(step.points).left;
      return node;
    })),
    h("div.meter", { tip: `Bobby's best display this year: ${rival} points`, role: "img" },
      h(`i.filled${total > rival ? ".win" : ""}`, { style: { width: percent(total / MOST_POINTS) } }),
      PRIZES.slice(1).map((step) => h("i.mark", { style: x(step.points) })),
      h("i.flag", { style: x(rival) })),
    h("div.scale", { "aria-hidden": "true" },
      PRIZES.slice(1).map((step) => h("span", { style: x(step.points) }, String(step.points))),
      h("b", { style: x(rival) }, `Bobby ${rival}`)));
}
