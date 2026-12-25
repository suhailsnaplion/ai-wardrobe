# Modo

Photograph the clothes you own, get a catalogue, and get new outfits from it.

- `docs/`: the website. Plain HTML, CSS and JavaScript, served by GitHub Pages.
- `supabase/`: the database, private photo storage, access rules and four server functions.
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
5. **Login links.** In Supabase, open Authentication > URL Configuration. Set the Site URL to the Pages address, and
   add it to the redirect URLs.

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
| `DAILY_LOOK_LIMIT` | 10 | Model pictures per person per day |
| `DAILY_TOTAL_LOOK_LIMIT` | 50 | Model pictures per day for everyone together |

Anyone who signs up spends your OpenAI credit, up to these limits. Set a monthly budget in OpenAI too.

## Trying it without any accounts

Needs [Deno](https://deno.com). Nothing here costs money.

```bash
deno run -A --no-lock tests/dev.ts
```
```bash
deno test -A --no-check --no-lock tests/app_test.ts
```

## Changing the site

Browsers keep old copies of files for a while. After changing anything in `docs/`, change the `?v=` number in
`docs/index.html` and at the top of `docs/js/app.js` so everyone gets the new version.

## Never commit

Photos and secret keys. `.gitignore` blocks image files and `.env` files.
