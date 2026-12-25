# Modo

Photograph the clothes you own, get a catalogue, and get new outfits from it.

- `docs/`: the website. Plain HTML, CSS and JavaScript, served by GitHub Pages.
- `supabase/`: the database, private photo storage, access rules and seven server functions.
- `tests/`: a free local copy of everything, with made-up AI answers.

Supabase holds accounts, photos and the catalogue. OpenAI does all the thinking: finding each item, writing its
title, description and tags, spotting repeats, choosing outfits, and picturing an outfit on a dummy model. Weather comes from Open-Meteo.

## Going live

1. **Supabase project.** Create one at supabase.com, then from this folder:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```
   ```bash
   npx supabase db push
   ```
   ```bash
   npx supabase functions deploy --use-api
   ```
2. **OpenAI key.** In Supabase, open Edge Functions > Secrets and add `OPENAI_API_KEY`. It goes nowhere else.
3. **Connect the site.** Put the project URL and *publishable* key in `docs/js/config.js`. Both are safe to publish.
4. **GitHub Pages.** Push to `main`, then Settings > Pages > Deploy from a branch > `main` and `/docs`.
5. **Login links.** In Supabase, open Authentication > URL Configuration. Set the Site URL to
   `https://getmodo.vercel.app/` (the same address as `SITE_URL` in `docs/js/config.js`). Under Redirect URLs add
   `https://getmodo.vercel.app/**` and, for local work, `http://127.0.0.1:54380/**`. Remove any `github.io` address.
   Optional: links that also work when opened in another browser. In Authentication > Emails, point the button of each
   template at `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=signup` (`recovery` for the password reset email).

Optional secrets, next to the OpenAI key:

| Name | Default | What it does |
|---|---|---|
| `OPENAI_MODEL` | `gpt-6.1-terra` | Reads photos and picks outfits |
| `OPENAI_IMAGE_API_KEY` | the main key | A separate OpenAI key, used only for pictures on a model |
| `OPENAI_IMAGE_MODEL` | `gpt-image-2.6-sunburst` | Makes the pictures on a model |
| `OPENAI_IMAGE_QUALITY` | `medium` | `low` is cheaper, `high` is sharper and dearer |
| `SITE_ORIGIN` | any site | Limits which site can call the functions, e.g. `https://you.github.io` |
| `DAILY_PHOTO_LIMIT` | 60 | Photos read per person per day |
| `DAILY_SUGGEST_LIMIT` | 20 | Outfit requests per person per day |
| `DAILY_TOTAL_LIMIT` | 300 | Photos and outfit requests per day for everyone together |
| `DAILY_TOTAL_LOOK_LIMIT` | 50 | Model pictures per day for everyone together |

| `DAILY_STYLE_LIMIT` | 40 | Stylist's notes, gap analyses and written verdicts per person per day |
| `DAILY_PRODUCT_LIMIT` | 20 | Products checked per person per day |
| `SERPAPI_KEY` | none | Finds real Myntra and Amazon products (serpapi.com). Without it, people get search links |
| `DAILY_SHOP_LIMIT` | 12 | Product searches per person per day |
| `DAILY_TOTAL_SHOP_LIMIT` | 30 | Product searches per day for everyone together |
| `AMAZON_AFFILIATE_TAG` | none | Put on every Amazon link |
| `ADMIN_EMAIL` | none | Where upgrade requests are emailed |
| `RESEND_API_KEY` | none | Sends those emails, from resend.com. Without it, requests are still saved |
| `EMAIL_FROM` | Resend's test sender | The sender, once you have verified a domain with Resend |
| `MYNTRA_AFFILIATE_PREFIX` | none | A link-wrapping address from an affiliate network, put in front of Myntra links |

Anyone who signs up spends your OpenAI credit, up to these limits. Set a monthly budget in OpenAI too.

## Trying it without any accounts

Needs [Deno](https://deno.com). Nothing here costs money.

```bash
deno run -A --no-lock tests/dev.ts
```
```bash
deno test -A --no-check --no-lock tests/app_test.ts
```
```bash
deno test -A --no-check --no-lock tests/engine_test.ts
```

Add `--shops` to the first command to see made-up shop results.

## Style Intelligence

- `docs/js/engine.js` works out every outfit, gap and verdict with fixed rules, on the person's own device.
- `docs/js/garments.js` lifts clothes off their backgrounds (also on the device, computers only) and lays outfits out.
- `stylist` writes names, notes, gap ideas and verdicts. `check-product` reads a product. `shop` finds products.

The cut-out tool in `docs/vendor/cutout/` is SlimSAM (Apache 2.0, from Xenova/slimsam-77-uniform) run by ONNX Runtime Web 1.31.1 (MIT).

## Changing the site

Browsers keep old copies of files for a while. After changing anything in `docs/`, change the `?v=` number in
`docs/index.html` and in every file in `docs/js/` that mentions it, so everyone gets the new version.

## Never commit

Photos and secret keys. `.gitignore` blocks image files and `.env` files.

## Picture limits and upgrades

Edit these in Supabase's table editor. Changes apply at once, with no code change.

- `plans`: each plan's `look_limit` (model pictures in any 24 hours), `price_text` and `about`. Add rows for more tiers; a higher `position` is offered as an upgrade.
- `user_limits`: one person's plan. `look_limit` here, when filled in, wins over the plan.
- `upgrade_requests`: who asked, when, and for what. After changing someone's `plan_id`, set `status` to `upgraded` so they can ask again later.

Only pictures that work are counted. `DAILY_TOTAL_LOOK_LIMIT` still caps everyone together, so raise it as people upgrade.

## How many clothes outfits need

`LEAST` in `docs/js/engine.js` sets how many different tops, bottoms and shoes someone needs before outfits are made (4 of each). Jackets are optional; add `layer: 4` to require them. Pieces that look the same count once. A dress counts as both a top and a bottom.
