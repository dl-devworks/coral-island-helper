// Ranching maths: what one grown animal earns. Like the crops, everything sells the day it is collected.
import { SEASON_DAYS, sale } from "./planner.js";

export const YEAR = 4 * SEASON_DAYS;
// Where animals come from, each with a picture for its tick.
export const RANCHES = { Coop: "animal_Chicken", Barn: "animal_Cow", Savannah: "animal_Buffaloo", Underwater: "animal_Mermoo" };
// Machines that can process what animals make.
export const RANCH_MACHINES = ["PreserveJar", "Keg", "Barrel", "Loom", "CheesePress", "MayoniseMachine", "OilPress"];

export const ranchOf = ({ shop, building }) =>
  shop.includes("Savannah") ? "Savannah" : building === "UnderwaterRanch" ? "Underwater" : building.startsWith("Coop") ? "Coop" : "Barn";

// `large` is the chance of large produce, from 0 to 1. Golden produce is left out: only contest winners make it.
export function earnings(animal, large, owned) {
  const goods = [["small", 1 - large], ["large", large]].filter(([, share]) => share > 0).map(([size, share]) => {
    const produce = animal.produce.find((some) => some.size === size);
    return { produce, share, sale: sale({ ...produce, item: produce.id }, owned) };
  });
  const each = goods.reduce((total, good) => total + good.share * good.sale.value, 0);
  const every = animal.days_between_produce;
  const cost = animal.price / animal.animals_per_purchase;
  const rounds = Math.floor((YEAR - animal.days_to_grow) / every); // collections in the first year
  return {
    goods, cost, rounds, perDay: each / every,
    year: rounds * each - cost,
    paidBack: animal.days_to_grow + Math.ceil(cost / each) * every, // days after buying it
  };
}
