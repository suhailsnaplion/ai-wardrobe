// Try the app without any accounts:  deno run -A tests/dev.ts   then open http://127.0.0.1:54380
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import { found, look, outfits, person, startStack } from "./stack.ts";

const s = await startStack(54380), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tops = [["Navy cotton shirt", "Navy"], ["Maroon overshirt", "Maroon"], ["Olive polo", "Olive"]];
let photos = 0;
const sized = (text: string, x: number, y: number, w: number, h: number) => { const [W, H] = text.match(/is (\d+) x (\d+)/)!.slice(1).map(Number); return { x1: Math.round(x * W), y1: Math.round(y * H), x2: Math.round((x + w) * W), y2: Math.round((y + h) * H) }; };
const usual = s.ai.check;
s.ai.check = (b) => b.text.format.name === "wearing_note" && /replace|swap|instead/i.test(b.input[0].content[0].text) ? { how: null, changes_clothes: true } : usual(b);
s.ai.answer = async (b) => {
  await wait(b.images ? 6000 : 3000);
  if (b.images) return encodeBase64(await Deno.readFile(new URL("../docs/img/pant.avif", import.meta.url)));    // stands in for the model picture
  const text = b.input[0].content.at(-1).text as string, job = b.text.format.name;
  if (job === "combinations") return { outfits: [...text.matchAll(/^(\d+)\. items/gm)].map((m) => ({ number: Number(m[1]), title: ["Off-Duty Classic", "Sunday Polish", "Quiet Contrast", "City Weekend", "Easy Does It", "Warm Neutrals"][(Number(m[1]) - 1) % 6], style: "Clean lines and a calm palette, with one warmer note to keep it from feeling flat.", occasions: ["Casual", "Date"], adjust: 2, wearable: true })) };
  if (job === "revised_outfit") {
    const all = [...text.matchAll(/^\{"number":(\d+).*?"category":"([^"]+)"/gm)].map((m) => [Number(m[1]), m[2]] as const), now = JSON.parse(text.match(/"items":(\[[^\]]*\])/)![1]) as number[];
    const out = (text.match(/Pieces to replace: ([\d, ]+)/)?.[1] ?? "").split(",").map(Number).filter(Boolean), cat = (n: number) => all.find((x) => x[0] === n)?.[1];
    const swap = out.length ? out : now.slice(0, 1);
    return { outfit: { title: "Softer Take", reason: "The lighter piece lifts the whole look.", occasion: "Casual", item_numbers: now.map((n) => swap.includes(n) ? all.find((x) => x[1] === cat(n) && !now.includes(x[0]))?.[0] ?? n : n) }, asked_for_it: true, reply: "We swapped that for something lighter you already own.", wear: null, learned: ["Prefers softer colours"] };
  }
  if (job === "wardrobe_gaps") {
    const g = (name: string, category: string, type: string, colour: string, search: string, reason: string) => ({ name, category, type, colour, pattern: "Plain", fabric: "Cotton", style: "Relaxed, straight cut", season: [], occasion: ["Casual"], reason, search });
    return { summary: "Your wardrobe is relaxed and built on neutrals, with strong outer layers. It leans on just a few trousers, which limits how often each top gets worn.", strengths: ["Versatile neutrals", "Good outerwear", "Shoes for most days"],
      gaps: [g("Navy chinos", "Bottoms", "Chinos", "Navy", "men navy chinos", "They'd anchor your white shirt and black tee, and dress up your trainers."), g("Light blue shirt", "Shirts and Tops", "Button-up shirt", "Light blue", "men light blue shirt", "It softens your brown jacket and works with every pair of trousers."), g("Grey sneakers", "Shoes", "Sneakers", "Grey", "men grey sneakers", "A quieter pair for your darker outfits."), g("Olive overshirt", "Jackets", "Overshirt", "Olive", "men olive overshirt", "A light layer between a tee and your bomber."), g("Black tee", "Shirts and Tops", "T-shirt", "Black", "black tee", "Another tee.")] };
  }
  if (job === "advice") return { headline: "A smart, hard-working buy", explanation: "It pairs with most of your tops and all your shoes. You have nothing quite like it, so it adds outfits rather than repeating them.", better_idea: "Navy chinos would unlock more outfits than another top." };
  if (job === "product") return { is_clothing: true, title: "Bronze bomber jacket", brand: "Roadster", price: 2499, description: "A lightweight zip-up bomber.", category: "Jackets", type: "Bomber jacket", colour: "Rust", pattern: "Plain", fabric: "Polyester", season: ["Winter", "Autumn"], occasion: ["Casual"], tags: ["bomber"], box: sized(text, .095, .13, .81, .87) };
  // Real sample photos, recognised by their size, so the cut-outs can be judged properly.
  const real = ({
    "700 x 1050": [["Bottoms", "Khaki trousers", "Trousers", "Beige", .24, .235, .55, .58], ["Shoes", "White sneakers", "Low-top sneakers", "White", .32, .785, .57, .155], ["Jackets", "Denim jacket", "Denim jacket", "Blue", .06, 0, .77, .25]],
    "700 x 560": [["Shirts and Tops", "White dress shirt", "Dress shirt", "White", .135, .01, .72, .95], ["Accessories", "Dotted brown tie", "Tie", "Brown", .45, .08, .105, .81]],
    "700 x 394": [["Shoes", "Brown leather shoes", "Dress shoes", "Brown", 0, 0, .9, .93]],
    "600 x 600": [["Shirts and Tops", "Black crew-neck tee", "Short-sleeve T-shirt", "Black", .17, .17, .65, .8]],
  } as Record<string, any[]>)[text.match(/is (\d+ x \d+) pixels/)?.[1] ?? ""];
  if (job === "wardrobe_photo" && real) return { people: [], items: real.map(([category, title, type, colour, ...box]) => found({ category, title, type, colour, season: [], occasion: ["Casual"], description: title + ".", box: sized(text, ...box as [number, number, number, number]) })) };
  if (b.text.format.name === "wardrobe_photo") {
    if (text.includes("is 800 x")) return { people: [person(1), person(2)], items: [...look(0, { person_number: 1 }), ...look(400, { person_number: 2 })] };
    const [title, colour] = tops[photos++ % 3], items = look(), again = Number(text.match(/(\d+)\. Khaki chinos/)?.[1]) || null;
    Object.assign(items[0], { title, colour }, photos === 1 ? { partly_hidden: true, hidden_note: "The hem is tucked in.", unsure_fields: ["colour", "fabric"], unsure_note: "The light is dim." } : {});
    if (photos === 2 && again) Object.assign(items[1], { same_as_number: again, same_as_reason: "Same colour and cut." });
    return { people: [], items };
  }
  const n = [...text.matchAll(/^\{"number":(\d+).*?"category":"([^"]+)"/gm)].map((m) => [Number(m[1]), m[2]] as const);
  const of = (c: string) => n.filter((x) => x[1] === c).map((x) => x[0]), sets: any[] = [];
  for (const a of of("Shirts and Tops")) for (const p of of("Bottoms")) for (const f of of("Shoes")) sets.push([a, p, f]);
  return outfits(...sets.slice(0, 6).map((x, i) => text.includes("Day 1") && i < 3 ? [x, i + 1] as any : x));
};
// Made-up shop results, so the product cards can be seen without a real search key.
if (Deno.args.includes("--shops")) {
  Deno.env.set("SERPAPI_KEY", "local");
  s.ai.web = (to) => !to.includes("serpapi") ? null : Response.json(to.includes("engine=amazon")
    ? { organic_results: [["Slim Fit Navy Chinos for Men", 1299], ["Stretch Chinos, Black", 1799]].map(([title, price], i) => ({ asin: "B0TEST000" + i, title, thumbnail: "https://m.media-amazon.com/sample.jpg", price: `₹${price}`, extracted_price: price })) }
    : { shopping_results: [["Men Navy Blue Slim Fit Chinos Trousers", 1499], ["Men Olive Cargo Joggers", 999]].map(([title, price], i) => ({ title, source: "Myntra", product_link: "https://www.google.com/shopping/" + i, thumbnail: "https://encrypted-tbn0.gstatic.com/sample" + i, price: `₹${price}`, extracted_price: price })) });
}
console.log("Open http://127.0.0.1:54380");
