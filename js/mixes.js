// The fewest seed mixes that let you ship enough of an ocean crop for the Merfolk store to sell its seeds.

// [{crop, mixes, plants, seeds, harvests, parts: [crop, ocean item, kelp]}], cheapest seeds first.
export function seedMixes(crops, { ship, made }) {
  return crops.map((crop) => ({ crop, mix: crop.sources.find((source) => source.mix)?.mix })).filter(({ mix }) => mix).map(({ crop, mix }) => {
    const harvests = crop.regrow > 0 ? crop.max_harvests || ship : 1;
    const plants = Math.ceil(ship / (harvests * crop.yield));
    const mixes = Math.ceil(plants / made);
    // Two mixes list 0 kelp in the game's files but 1 everywhere else, so count 1 to be safe.
    const parts = mix.map((part) => ({ ...part, needed: mixes * Math.max(part.amount, 1), unsure: part.amount === 0 }));
    return { crop, mixes, plants, seeds: mixes * made, harvests, parts };
  }).sort((a, b) => a.crop.cost - b.crop.cost);
}

// How much of each kelp the given mixes need together: {id: {name, needed}}.
export function kelpFor(list) {
  const kelp = {};
  for (const { parts } of list) {
    const { id, name, needed } = parts[2];
    kelp[id] = { name, needed: (kelp[id]?.needed ?? 0) + needed };
  }
  return kelp;
}
