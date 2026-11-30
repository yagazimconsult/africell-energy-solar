# Africell Aba Inventory: setup and guide

The inventory app lives inside this website project at `/inventory`, but it uses its **own Supabase
project** ("inventory app", `vghwxfronwgwwyhqsnbz`). Staff, sales, customers and receipts are never
stored in the public website's database.

```
Website  ──►  Supabase project orwexjkqmlpafqtjyqul   (catalogue, enquiries, customer accounts)
/inventory ─►  Supabase project vghwxfronwgwwyhqsnbz   (shipments, stock, sales, receipts, users)
```

## 1. One-time setup

1. **Create the tables.** Open the inventory project at supabase.com/dashboard → **SQL Editor** → **New query**.
   Paste and run, in this order:
   1. `migrations/20261113000100_inventory_schema.sql`
   2. `migrations/20261113000200_inventory_functions.sql`
   3. `migrations/20261113000300_inventory_grants.sql` (table permissions; without it signed-in users get "permission denied")
   4. (optional) `seed/sample-products.sql` for example products
   > The first file refuses to run on the website's database, so a wrong paste cannot damage the website.
2. **Add the keys.** In the inventory project open **Project Settings → API** and copy the **publishable**
   key (starts `sb_publishable_`). Put it in `.env`:
   ```
   NEXT_PUBLIC_INVENTORY_SUPABASE_URL=https://vghwxfronwgwwyhqsnbz.supabase.co
   NEXT_PUBLIC_INVENTORY_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   Never put the **secret** / service-role key in this app or in chat.
3. **Create the first user.** In the inventory project: **Authentication → Users → Add user → Create new user**
   (tick *Auto Confirm User*). The first user created automatically becomes the **administrator**.
4. **Leave sign-ups ON.** Staff use **Request access** on the sign-in screen. New accounts wait as
   *Awaiting approval* and the database shows them nothing until the administrator gives them a role
   under **Inventory → Users & roles**. Staff reset their own password with **Forgot password?**.
5. **Email links:** in **Authentication → URL Configuration** add `http://localhost:3000/inventory` and the live
   `https://…workers.dev/inventory` address to the Redirect URLs, or confirm/reset links will not open the app.
6. Start the website (`Start website.cmd`) and open <http://localhost:3000/inventory>.

## 2. Who can do what

| | Administrator | Aba staff | Lagos |
|---|:-:|:-:|:-:|
| See dashboard, stock, alerts, shipments, sales, receipts, reports | ✅ | ✅ | ✅ |
| Register a shipment leaving Lagos (time, truck, items) | ✅ | | ✅ |
| Record arrival, offloading, good/damaged counts, acknowledge | ✅ | ✅ | |
| Record sales, vehicle/on-foot, goods condition, attach receipts | ✅ | ✅ | |
| Correct stock, add/edit products and customers | ✅ | ✅ | add products only |
| Cancel a sale, manage users, read the audit log | ✅ | | |

## 3. How a container flows through the app

1. **Lagos** → *Shipments → Register shipment*: truck, driver, the date/time it **left Lagos**, and the quantities of each product (panels in W, batteries in kWh/Ah, inverters in kVA).
2. **Aba** opens the shipment: *Mark as arrived* records the **arrival time**.
3. **Aba** → *Record offload & condition*: **offload start and finish times**, then either tick **"Everything arrived in good condition"** or enter good/damaged counts per item. Saving **acknowledges** the shipment.
4. **Stock** increases by the *good* count only. Damaged items are recorded but never become sellable stock.
5. **Lagos** sees the acknowledgement on the same shipment page (who checked it, when, and the result).

## 4. How a sale flows

*New sale*: customer name, products and quantities (stock is checked), payment, **vehicle number or "came on foot"**,
who collected, and whether the goods **left in good condition**. Optionally attach a receipt/transfer slip. The app
creates a numbered, printable receipt linked to the customer; Lagos can open it and the attached file.
Selling more than is in stock is blocked. An administrator can cancel a sale (stock returns automatically).

## 5. Alerts, charts and forecast

* A product at or below its **reorder level** shows a *Low stock* alert on the dashboard and Stock page for both branches; at zero it shows *Out of stock*.
* **Reports** shows monthly sales, the highest and lowest month, share by product type, top products, and a three-month forecast (a straight-line trend through your monthly sales, needs 3+ months of data, clearly labelled as an estimate).

## 6. Security design (for the inspection)

* Row Level Security is on for every table; signed-out visitors get **no access at all**.
* Shipments, sales and stock can only be changed through database functions that check the person's role and validate the data (times in order, enough stock, vehicle or on-foot, counts add up).
* Receipt files sit in a **private** storage bucket; links are signed and expire in 5 minutes.
* Every create/change/delete is written to the **audit log** with who and when.
* `/inventory` is hidden from search engines and excluded from the sitemap.

## 7. Known limits / next steps

* The Free Supabase plan pauses an unused project after about a week and has no automatic backups. Use the Pro plan (or export regularly) before relying on this for real stock.
* Not yet built: email/WhatsApp notification to Lagos when stock goes low (alerts are shown in the app), PDF export of receipts (use *Print → Save as PDF*).
