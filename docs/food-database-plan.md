# Food and supplement database: the plan

Agreed with the owner on Dec 21 2026. Built on the `food-database` branch.
To undo all of it, see "Safe point" in `CONTEXT.md`, section 4.

## The one rule: Simple stays exactly as it is

Food tracking has two modes. Everyone starts in Simple, and existing
accounts stay there until they choose otherwise.

- **Simple:** today's Food card, unchanged. Type what you ate, Repeat, done.
  No scan button, no nutrition, nothing new on screen.
- **Detailed:** adds Scan, food search, saved meals and nutrition.

The switch is "Food tracking" in the Account menu, so Simple shows nothing
new on the Food card. It will also be a question in the intro walkthrough. The choice is saved to the account. Switching never
deletes anything: details logged in Detailed are hidden in Simple and come
back on return. (Names are a suggestion; the owner can still change them.)

## Decisions

- **Nutrition is quiet.** One small strip on the Food card, tap to open. No
  goals, no "calories left", never "deficient".
- **Calories are hidden unless turned on**, everywhere, not just the strip.
  Asked for by the owner: seeing them makes some people overthink eating.
  They're still saved quietly, so turning them on later shows past days.
- **All three ways of eating:** scan packaged food, search plain foods, save
  meals that are made often.
- **Product not found:** type it in; only a name is required. Reading a
  photo of the label with AI is wanted, but later (cost per photo, needs a
  paid AI account).

## Where the data comes from (tested Dec 21 2026)

| Source | Used for | What the test showed |
|---|---|---|
| Open Food Facts | Packaged food | 5 of 6 groceries found, with ingredients. Volunteer-entered, so can be wrong or thin |
| USDA FoodData Central | Plain foods, and groceries the first one misses | Barcodes must be padded to 14 digits. Needs a free key |
| NIH supplement labels (DSLD) | Supplements | Barcode search is exact: 30 of 31 of its own labels found by barcode. Open Food Facts had 5 of those 31. Newest labels seen were from Sep 2025 |

- **Open Food Facts can be vandalised:** Cheerios' English name was "My Bff".
  Use the general name field, and consider asking USDA first for US groceries,
  since its data comes from the food companies.

Small samples: enough to pick sources, not to promise coverage.

- Open Food Facts allows 15 product lookups and 10 searches a minute, counted
  per user when the phone asks directly. So no search-as-you-type there, and
  lookups go straight from the phone.
- The USDA key can't be put in the app, where anyone could copy it. USDA
  lookups go through a small function on our own Supabase project.
- Open Food Facts data is under the ODbL: credit it on screen, and don't
  merge it with other sources into one shared public database. Each product
  keeps its source, and each person's saved copy is private. Have the lawyer
  check this along with the privacy policy.
- **To confirm before building on it:** USDA and NIH terms and rate limits,
  from their own pages.

## Amazon stickers

Things shipped by Amazon often carry its own warehouse sticker (a code like
`X00...` with the condition, such as "New", under it), which can cover the
store barcode. The code only means something inside Amazon, so no public
database can look it up. The owner hit this with a supplement.

- The scanner recognises the sticker, says so, and keeps looking for the
  store barcode, which wins when both are in view.
- It must also offer **search by name** right there, so there's always a way
  forward. This matters most for supplements.
- Once a person has picked the product, remember that sticker for them, so
  the next scan of the same sticker goes straight to it.

## Privacy

- Barcodes are read on the phone. The camera picture never leaves it.
- A lookup sends the barcode or search words, and like any web request the
  source sees the phone's internet address. No name, account or health data.
- The privacy policy draft needs a line about this before it goes live.

## Honest numbers

- Unknown is never counted as zero. Totals say what they cover ("from 3 of
  5 foods").
- The nutrition is stored with the entry when it's logged, so a later
  correction to a product never rewrites past days.
- Everything filled in from a database can be edited, and shows its source.

## When a barcode isn't found (steps 1 and 2 built Dec 21 2026)

The app looks further by itself, cheapest way first, through a small server
function (`api/barcode.js`, runs on Vercel, signed-in people only).

1. **USDA by barcode.** Built, but off until `FDC_API_KEY` is set in Vercel
   (a free key from https://fdc.nal.usda.gov/api-key-signup).
2. **Barcode to name, then a search by that name.** UPCitemdb gives the name:
   free, 100 a day and 6 a minute for everyone together, and their limit is
   per server address, so it can be used up by others. When it is, the person
   just sees "not found" as before. If the app outgrows it, the paid plan was
   $99 a month. The person picks the match; nothing is saved on a guess.
3. **AI web search, last. Not built.** Costs money each time (not measured
   yet) and needs a paid Anthropic account. Ask the owner first, and show
   where the numbers came from.

Name search: Open Food Facts only looks for words in the product's name, so
"larabar carrot cake" used to find nothing. `searchFoods` now matches each
word against the brand too, then falls back to the closest matches.

## Food sensitivities (built Dec 23 2026)

- Index section, Detailed only. Matching rules and other names are in
  `src/lib/sensitivities.js`; the warning is `SensitivityCheck`.
- Checks the ingredient list, allergen tags, supplement contents and their
  exact forms (`products.contents[].form`: Vitamin B12 as Methylcobalamin),
  and NIH allergy statements. "May contain" is a separate, softer warning.
- Open Food Facts search results leave out allergens, so the full record is
  read once one is picked. Products saved with less than their full label
  are read again from the Index; amounts never change.
- Typed-in simple entries aren't checked: there's no label.

## Scanning beyond the Food card (built Dec 23 2026)

- **Scan everywhere:** when adding supplements, foods and drinks in the
  Index, and drinks on the Day view. Only with Detailed turned on; Simple
  never shows a scan button.
- **Scan to match:** a supplement already in the Index gets an option to link
  it to its exact product, so its label comes with it.
- **Nutrients from supplements, in both places:** one quiet line at the bottom
  of Today's routine that opens a list (no preview), and a "with supplements"
  amount beside the vitamins and minerals in the Food card's fold-out.
- Checked: NIH labels carry amounts per serving for vitamins and minerals, but
  in mixed units (mg, mcg, IU, mg DFE), so they need converting. Many list
  things that aren't nutrients (monolaurin), which are shown as they are.
- **How it works** (`src/lib/supplements.js`): a supplement product keeps its
  label rows in `products.contents`. An Index supplement keeps every match in
  `interventions.matches` with the day it began, so matching never changes
  earlier days. A day's supplement nutrients are worked out on screen from what
  was checked off, not stored on the day.
- A label row counts toward a vitamin or mineral only when it names the
  nutrient itself. "Magnesium Glycinate 2,000 mg" is the whole compound, so it's
  listed as printed instead.
- Insights still use food and drinks only.
- If a dose changes to a unit the match can't convert, it stops counting and
  the Index says to match it again.

## Database changes (additive only)

- `products`: a person's own saved products (barcode, source, name, brand,
  serving, nutrients, ingredients, allergens).
- `saved_meals`: a name and its list of foods with amounts.
- One new column on `profiles` for the food mode.
- A logged food may carry a product link, an amount and its nutrition,
  inside the existing `extras` list. Test that the tagged old version keeps
  these when it edits a day.
- Same protection as every other table: own rows only, included in Export
  and in account deletion, works offline for products already saved.

## Stages (each tested, then shown to the owner before the next)

0. **Scanner test, before anything else.** iPhones have no built-in barcode
   reader for web apps, so the app must bring its own (zxing-wasm). A bare
   test page: scan, show the product, save nothing. If scanning is poor on
   the owner's phone, stop and rethink before building on it.
   **Passed on Dec 21 2026:** the owner tried it on their iPhone and it
   "worked great", apart from Amazon stickers (below).
1. **Food scanning (live Dec 21 2026,** after a full verified backup kept
   outside the repo**).** The Simple / Detailed switch, scan, look up, type in
   what's missing, saved products.
2. **Plain foods, saved meals.** Nutrition is in Insights, not in the Trends
   graphs: the owner decided on Dec 21 2026 that what matters is how food
   affects people. `src/lib/nutrients.js` compares someone's own higher and
   lower days and guards against false alarms with a shuffle test. The nutrition
   panel is already live: a strip attached to the bottom of the Food card
   with the day's macros, and a tap opens everything else.
3. **Supplement scanning.** Fills in an Index item: name, amount per
   serving, ingredients.
4. **Ingredients in insights** ("worse in the week after foods with X").
   Checks many more things at once, so it goes live only if simulated false
   alarms stay near 5%, like the rest.
5. **Later:** AI reading a label photo.
