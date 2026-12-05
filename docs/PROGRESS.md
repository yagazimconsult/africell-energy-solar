# Africell Energy Solar (Aba) — Website Progress Log

This page is updated after every piece of work, so you can always see what has been done,
what is happening now, and what is next. Newest entries are at the top of the log.

**Current focus:** the Africell website only. (The Deye website and the inventory app come later,
only when you say so.)

---

## Where to see the website

| Where | Link | Notes |
|---|---|---|
| On this computer | http://localhost:3000 | Works while the site is running on this PC. |
| Online (any phone or computer) | https://africell-energy-solar.yagazimconsult.workers.dev | Live on Cloudflare. Every push to GitHub updates it in about 4 minutes. Staff inventory: https://africell-energy-solar.yagazimconsult.workers.dev/inventory |
| Code | https://github.com/yagazimconsult/africell-energy-solar | Every change is committed here with a description. |

---

## Status at a glance

| Area | Status |
|---|---|
| Website design & all pages (Home, Products, Solutions, Support, Download, News, About, Contact, Quote) | ✅ Done |
| Product catalogue: 18 products (3 inverters, 5 batteries, 10 panels) with Deye-style spec tables | ✅ Done |
| Product data stored in Supabase (Africell project) | ✅ Done |
| Enquiry & quote forms saved to Supabase | ✅ Done |
| Sizing calculator (appliances → inverter, battery, panels) | ✅ Done |
| Quote: calculator → quote list → small/bulk purchase → WhatsApp customer care → invoice | ✅ Done |
| Maintenance & repair requests → WhatsApp technical team | ✅ Done |
| One WhatsApp number, every message labelled (purchase, maintenance, product, datasheet, general) | ✅ Done |
| Homepage slideshow with smooth image transitions (like Deye) | ✅ Done |
| Premium Africell-branded photos (modern homes, studio shots, showroom, contact cards) | ✅ All 9 live · showroom card waits for Google Business Profile |
| Phone & WhatsApp number | ✅ +234 707 518 4478 (07075184478) |
| Customer accounts (sign in, saved calculations, request history) | 🟡 Built · waiting on 2 Supabase dashboard settings |
| Showroom address | ✅ No. 13 Factory Road, Aba, Abia State |
| Email | ✅ africellaba@gmail.com |
| Facebook page (Africell Aba) | ✅ Linked in footer and Contact page |
| Written brand permission from Africell Lagos | ✅ Received |
| Online hosting (Cloudflare) | ✅ Live: https://africell-energy-solar.yagazimconsult.workers.dev |
| Domain name | ⏳ Not bought yet |
| Inverter & solar panel datasheets from Lagos | ⏳ Waiting on supplier |

---

## Next up

- "Visit the showroom" card photo and map: when the Google Business Profile is set up.
- See [IMAGE-BRIEFS.md](IMAGE-BRIEFS.md) for the full image plan.

---

## Log

### 2026-12-05 — Website products now match the inventory
- The website shows exactly the products Africell Aba stocks (from the inventory app): inverters 1.5, 4.2, 6.2 and 11kVA; lithium batteries 5kWh (24 V and 48 V versions), 10, 15 and 25kWh (51.2 V); solar panels 550W and 650W (2 per carton); and a new **All-in-One Systems** category (1kWh/500W and 2kWh/1000W).
- The old brochure models (5/7.5/10kVA inverters, HY and AF-WM batteries, 180–480W panels) are **hidden, not deleted**: they can be switched back on in Supabase (`is_published`).
- Only facts from the inventory are shown; full datasheets are marked "being confirmed with Africell Lagos". Prices are not shown on the website.
- The All-in-One picture is a drawing until a real photo is available. Battery and inverter pictures are the existing Africell product photos.

### 2026-12-01 — Website and inventory are live on Cloudflare
- Website: https://africell-energy-solar.yagazimconsult.workers.dev
- Inventory (staff only): https://africell-energy-solar.yagazimconsult.workers.dev/inventory
- Checked live: home, products, contact, sizing guide, account, quote, inventory sign-in, sitemap and robots all load; no browser errors.
- Build fixes: Worker name matches the dashboard, `npm run build` does the Cloudflare build, public Supabase values in `.env.production`, first deploy created the two KV caches.

### 2026-11-30 — Inventory: staff sign up and reset passwords themselves
- The inventory sign-in screen now has **Request access** (name, email, password) and **Forgot password?**.
- New accounts wait as *Awaiting approval* and see nothing until the administrator gives them a role (Aba staff or Lagos) in **Users & roles**.

### 2026-11-30 — Inventory app goes online with the website
- The staff inventory app (`/inventory`, its own Supabase project) is now in GitHub and deploys with the website on Cloudflare.
- The real data files (`supabase-inventory/data/`: waybills, drivers, customers, prices) stay on this computer only.

### 2026-11-30 — Ready for Cloudflare hosting
- The website is now set up to run on **Cloudflare Workers** (free plan) instead of Vercel, using the official OpenNext Cloudflare adapter.
- Pages still refresh from Supabase every 5 minutes, and `/api/revalidate?secret=...` still updates them at once (cache kept in Cloudflare KV).
- Tested: the Cloudflare build works and the site is 1.5 MB compressed (free limit is 3 MB).
- Next.js updated to 15.5.29 (needed by the adapter).
- Supabase had paused the free project after a week with no visits; it was restored the same day. Once the site is online and getting visits this stops happening.

### 2026-11-20 — Facebook page linked
- The **Africell Aba** Facebook page is now linked from the footer (every page) and the Contact page
  ("Follow Africell Aba on Facebook"). Saved in the Supabase site settings, so it can be changed there any time.

### 2026-11-20 — Brand permission received
- Africell Energy Solar (Lagos) gave written permission to use the Africell name and logo. The website's
  "Authorised Africell dealer in Aba, Abia State" line is now confirmed. Keep a copy of the letter on file.

### 2026-11-12 — Email address live
- **africellaba@gmail.com** replaced the placeholder email everywhere: header, footer, Contact page ("Email us" card),
  Privacy Policy and the business details Google reads. (Changed in the Supabase site settings, no code change.)

### 2026-10-21 — Customer accounts (optional)
- Customers can **create an account** (email + password; home/small or business/bulk buyer) at My account.
- **Sizing calculator:** "Save to my account" keeps a named calculation; reopen it any time from My account and turn it into a quote.
- **My account:** saved calculations, quotes and service requests with reference and status, contact details, change password.
- Signed-in customers get their details filled in on the quote and maintenance forms. Guests see no change.
- Database: new tables `customer_profiles` and `saved_sizings`, and `enquiries` now records which customer sent a request.
  Customers can only see their own records, never the team's internal notes. Supabase security check: no issues.
- Privacy Policy updated for accounts.

### 2026-10-16 — Showroom address
- Address **No. 13 Factory Road, Aba, Abia State** is now shown in the footer, on the Contact page
  ("Visit the showroom" card) and in the business details Google reads. "Get directions" opens Google Maps
  at that address. (Changed in the Supabase site settings, no code change.)

### 2026-10-16 — WhatsApp number live
- **0707 518 4478 is now the WhatsApp number too.** Every WhatsApp button opens a chat with it, with the
  labelled message filled in (🛒 purchase/quote, 🔧 maintenance/repair, 💬 product enquiry, 📄 datasheet,
  ❓ general). Checked on product pages, Downloads, Contact and the "What do you need?" chooser.
- Added a private "refresh now" link so changes made in the database show on the site immediately
  instead of after up to 5 minutes (protected by a secret key kept in `.env`).

### 2026-10-16 — Real phone number
- Africell Aba phone number **0707 518 4478** (shown as +234 707 518 4478) replaced the placeholder everywhere:
  header, footer, Contact page, product pages. "Call" buttons dial it directly. (Changed in the
  Supabase site settings, so no code change was needed.)

### 2026-10-16 — All product videos on site colours; phone slideshow fix
- **Inverter and solar-panel videos:** gold background removed, so all three product videos (inverter,
  battery, panel) now rotate directly on the site's navy/amber background. Smaller files too
  (inverter 1.7 MB, panel 0.9 MB).
- **Homepage slideshow on phones:** headline moved to the lower part of each slide with a bottom fade, so
  the products show clearly in the top half; slide dots made shorter so the right arrow no longer gets cut
  off on small phones (it did with five slides).

### 2026-10-15 — Product videos on the category pages
- Your three product videos now replace the still images at the top of each product range:
  **Inverters** → the rotating Africell inverter, **Lithium batteries (HY Series)** → the rotating Africell
  wall battery, **Solar panels** → the rotating panel. Each video was checked frame by frame so the
  right product goes on the right page.
- Cropped out the AI generator's "✦" watermark, removed the sound, and compressed them from ~13 MB to
  3 MB (battery: 0.9 MB). They play silently on a loop, start only when scrolled into view (saves mobile
  data), and show a still image for visitors who turn off animations.
- **Battery video:** background removed, so the battery now rotates directly on the site's navy/amber
  background. Inverter and panel keep their gold background (framed in navy) until tomorrow.

### 2026-10-15 — Logo and "Aba" tag
- The "ABA" tag now sits right after the word SOLAR (header and footer) instead of floating on its own,
  so it reads as one name: AFRICELL ENERGY SOLAR · ABA.
- Fixed the footer showing the company name twice (the sun symbol image carried its own small text).
- Removed the empty space around the header logo; browser-tab icon is now the clean sun-and-globe symbol.

### 2026-10-15 — Contact card images and storage slide
- Contact page cards now have premium Africell images across the top with the icon badge overlapping:
  **WhatsApp** (customer chatting at home, Africell battery behind), **Call us** (customer-care advisor,
  AFRICELL sign and inverter behind), **Email** (laptop with a quote email and an Africell brochure).
- **Visit the showroom** keeps a branded map-style header until the Google Business Profile photos/map.
- New luxury **technical-room** image (Africell inverter + two Africell batteries) added as homepage
  slide 3 ("Quiet, clean power through every outage") and as the LiFePO4 battery guide image.
- All AFRICELL lettering zoom-checked: spelled correctly.

### 2026-10-15 — Viewing locally & connection resilience
- Added **Start website.cmd**: double-click to run the site on this computer (opens http://localhost:3000).
- The site now retries database requests automatically when the internet briefly drops, and shows a
  friendly "We couldn't load this page, Try again" screen instead of a technical error if it is fully offline.

### 2026-10-14 — Slideshow arrows
- Homepage slideshow arrows moved to the sides like Deye's: previous arrow on the left, next arrow on the
  right, centred vertically and larger. On phones and tablets they stay small beside the dots (side arrows
  would cover the headline), and phones can now **swipe** left/right between slides.

### 2026-10-14 — Labelled WhatsApp requests
- One WhatsApp number for everything, but **every message now starts with what the customer wants**:
  🛒 PURCHASE / QUOTE REQUEST · 🔧 MAINTENANCE / REPAIR REQUEST · 💬 PRODUCT ENQUIRY ·
  📄 DATASHEET REQUEST · ❓ GENERAL ENQUIRY.
- General WhatsApp buttons (floating green button, header, footer, mobile menu, Contact page, call-to-action
  bands) now first ask **"What do you need?"** and open WhatsApp with the right label already typed in.
- Buttons that already know the reason (product pages, datasheet requests, quote form, service form,
  sizing calculator) go straight to WhatsApp with the matching label.

### 2026-10-14 — Quote flow and maintenance requests
- **Quote:** the sizing calculator's result (appliances, load, daily energy) now travels to the quote
  page together with the suggested products; quantities can be changed there. The quote form asks for
  **Small purchase or Bulk purchase** and whether **installation** is needed.
- After sending, the customer gets a **reference number** (e.g. Q-1014-4416), a clear "how payment works"
  note (no payment on the website; pay against the invoice sent by our team) and is taken to
  **WhatsApp customer care** with the whole quote already typed in.
- **Maintenance & repair:** new page (Support → Maintenance & Repair) where customers choose the product,
  urgency, describe the problem and pick a visit date; they get a reference (M-…) and continue on
  **WhatsApp with the technical team**. Linked from the menu, footer, Support, Warranty and every
  product page ("Already own one? Request service").
- Every request is saved in the database with its reference and details. No database changes were needed.
- WhatsApp hand-off goes to the Contact page until the real WhatsApp number is added.

### 2026-10-14 — Premium Africell images live
- Generated 5 premium images in the style of the Lagos Africell banners, with every inverter and battery
  drawn from photos of the real Africell units and showing the "Premium AFRICELL" name:
  ultra-modern villa at dusk, Africell product family on studio podiums, modern office with rooftop solar,
  upscale Africell showroom, family at home during a blackout.
- Zoom-checked all AFRICELL lettering: spelled correctly everywhere (the 15kWh battery even reads
  "LiFePO4 BATTERY 51.2V300AH", matching the real label).
- New homepage slideshow: villa → product family → office → showroom. Also updated the Home Solar,
  Shops & SMEs and Commercial pages, the About page, the "Why buy from us" band, two guides and the
  image shown when the site is shared on WhatsApp/social media.
- Removed every one of yesterday's plain images from the site.

### 2026-10-13 — Slideshow, scroll animations and our own photos
- Homepage hero is now a Deye-style slideshow: 4 slides that crossfade every 7 seconds with a slow
  zoom, animated headlines, arrows and progress dots. Pauses when you hover; respects phones set to
  "reduce motion".
- Cards and section titles now fade up gently as you scroll.
- Generated 5 original, high-quality photos set in Nigeria (modern Aba home at dusk, utility room with
  inverter and battery, school/clinic campus with rooftop solar, installers on a roof, a showroom).
  Equipment is unbranded and there is no text or logos in them.
- Replaced every house/rooftop/lifestyle photo that came from the Lagos website. Africell product photos
  (inverters, batteries, panels) are still used, since they show the actual products.
- 4 more photos (Aba shop street, family at home during an outage, panel close-up, bungalow at sunset)
  could not be generated today: the image account hit its daily limit. Queued for next time.

### 2026-10-13 — Progress log and preview
- Added this progress log (`docs/PROGRESS.md`).
- Scope confirmed: Africell website only; contact details stay placeholders.

### 2026-10-13 — Connected the website to Supabase
- Created database tables for the catalogue (brand → category → series → product), enquiries,
  site settings (phone/email/address/hours), prices (admin-only) and admin users.
- Security: visitors can only read the published catalogue and submit enquiries.
  Removed a default permission that would have allowed wiping tables. Supabase security check: no issues.
- Loaded all 18 products into the database; the website now reads everything from it
  (changes show on the site within 5 minutes).
- Every enquiry and quote request is now saved, so none are lost.
- Tested: pages load from the database; a test enquiry was stored (marked "spam" as a test);
  invalid phone numbers and spam bots are rejected.

### 2026-10-12 — Code on GitHub
- Pushed the website to `yagazimconsult/africell-energy-solar`; `.env` and secrets excluded.
- Added the project-only Supabase connection.

### 2026-10-11 — Built the Africell website
- Reviewed africellsolar.com and deyeinverter.com; adopted Deye's site structure.
- Pulled product information, images and the logo from africellsolar.com; cleaned the images.
- Found data problems on the Lagos site (identical specs for every solar panel, empty inverter pages);
  only verified figures are shown, the rest say "To be confirmed".
- Built all pages, mobile-friendly, with WhatsApp enquiry buttons and a quote list.

---

## How to put the website online (Cloudflare)

1. Go to https://dash.cloudflare.com and sign in (or create a free account).
2. Open **Workers & Pages → Create → Import a repository**, connect **GitHub** with the **yagazimconsult** account and pick `africell-energy-solar`.
3. Settings:
   - **Project name:** `africell-energy-solar` (must match `wrangler.jsonc`)
   - **Build command:** `npx opennextjs-cloudflare build`
   - **Deploy command:** `npx wrangler deploy`
4. Under **Advanced → Build variables**, add the values from the `.env` file on this computer:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   `NEXT_PUBLIC_INVENTORY_SUPABASE_URL`, `NEXT_PUBLIC_INVENTORY_SUPABASE_PUBLISHABLE_KEY` (inventory app at `/inventory`)
   (and `NEXT_PUBLIC_SITE_URL` once the domain is bought).
5. Click **Deploy**. The first deploy creates the two KV caches by itself and gives a link like
   `https://africell-energy-solar.yagazimconsult.workers.dev`.
6. In the Worker's **Settings → Variables and Secrets**, add `REVALIDATE_SECRET` as a **Secret** (same value as in `.env`).
7. In **Supabase → Authentication → URL Configuration**, add `https://africell-energy-solar.yagazimconsult.workers.dev/**` to the Redirect URLs (needed for password-reset emails). Do the same in the **inventory** Supabase project.

After that, every change pushed to GitHub goes live automatically.
When the domain is bought: Worker → **Settings → Domains & Routes → Add custom domain**.
