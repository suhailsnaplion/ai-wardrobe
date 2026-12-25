// Try the app without any accounts:  deno run -A tests/dev.ts   then open http://127.0.0.1:54380
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import { look, outfits, person, startStack } from "./stack.ts";

const s = await startStack(54380), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tops = [["Navy cotton shirt", "Navy"], ["Maroon overshirt", "Maroon"], ["Olive polo", "Olive"]];
let photos = 0;
s.ai.answer = async (b) => {
  await wait(b.images ? 3000 : 500);
  if (b.images) return encodeBase64(await Deno.readFile(new URL("../docs/img/pant.avif", import.meta.url)));    // stands in for the model picture
  const text = b.input[0].content.at(-1).text as string;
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
console.log("Open http://127.0.0.1:54380");
