# Chocolate order weather

Upload the web orders export. For every shipment with a chocolate item, the app shows the weather at the ship-to address: today's temperature and high, plus the 5 days up to the requested arrival date (or today and the next 4 days for ASAP orders). Warm days are flagged:

- **Watch:** high of 69–72°F
- **Hold:** high of 73°F and up

You can change both numbers on the page. The grid downloads as an .xlsx file.

## How it works

- The orders CSV is read **in your browser**. Only the order number, ship-to name and address, items and dates are kept, saved in that browser. Card details, emails, phone numbers and gift notes are skipped.
- Only ZIP codes are sent to the server, which turns them into map points and asks the **National Weather Service** (api.weather.gov) for the forecast. It's free, needs no key, is fine for business use, covers US addresses only, and reaches about 7 days ahead. Orders further out show "Too far out to forecast" but still get today's check.
- The chocolate SKU list is built in (`data/chocolate-products.json`, from chocolate_products.xlsx). Upload a new .xlsx on the upload screen to replace it.
- An order counts as **ASAP** when its arrival date matches its order date.
- If the export's column layout ever changes, update the column numbers at the top of `lib/orders.ts`.

## Where it lives (same setup as the UPS Invoice Processor)

- GitHub: mother-myricks/chocolate-weather-tracker (branch: main)
- Hosting: Vercel, connected to the GitHub repo. Every push to main deploys automatically.
- Suggested local folder: S:\Kate\apps\chocolate weather tracker
- Environment variables, set in Vercel under Project Settings › Environment Variables and never committed: APP_PASSWORD and NWS_CONTACT_EMAIL. For local testing they go in .env.local, which is gitignored. .env.example is committed.

## First-time setup (PowerShell, one command per step)

1. On github.com, create a new **private** repository under mother-myricks named `chocolate-weather-tracker`. Leave "Add a README" unchecked.
2. Unzip this project to `S:\Kate\apps\chocolate weather tracker`, so that `package.json` sits directly in that folder.
3. Open PowerShell in that folder:
   `cd "S:\Kate\apps\chocolate weather tracker"`
4. `git init`
5. `git add -A`
6. `git commit -m "First version of the chocolate weather tracker"`
7. `git branch -M main`
8. `git remote add origin https://github.com/mother-myricks/chocolate-weather-tracker.git`
9. `git push -u origin main`
10. On vercel.com, choose Add New › Project, import `mother-myricks/chocolate-weather-tracker`, add the two environment variables, and click Deploy.

## Shipping changes later

Same as the UPS app: unzip the new version over the project folder (keep the .git folder), then run `git status`, `git add -A`, `git commit -m "message"` and `git push`. Vercel redeploys automatically. If git says "nothing to commit", the files weren't copied into the right folder.

## Run it on your computer (VS Code)

1. Install [Node.js](https://nodejs.org) 20 or newer, and [Git](https://git-scm.com).
2. Unzip this folder and open it in VS Code (File › Open Folder).
3. Open the terminal (Terminal › New Terminal) and run:
   ```
   npm install
   cp .env.example .env.local
   npm run dev
   ```
   In PowerShell, use `Copy-Item .env.example .env.local` instead of `cp`.
4. Put your email in `.env.local` as `NWS_CONTACT_EMAIL`. The weather service asks apps to identify themselves.
5. Open http://localhost:3000 and drop in the orders CSV.

## Put it on GitHub (from VS Code)

1. Click the Source Control icon in the left bar, then **Publish to GitHub**.
2. Choose **Publish to GitHub private repository**, and sign in to GitHub if VS Code asks.
3. Order CSVs are listed in `.gitignore`, so they are never uploaded. Keep it that way: they contain customer and card details.

## Deploy on Vercel

1. Go to https://vercel.com/new, sign in with GitHub, and import the repository.
2. Before you click Deploy, open **Environment Variables** and add:
   - `APP_PASSWORD`: a password for the site. The browser asks for a username and password, and any username works.
   - `NWS_CONTACT_EMAIL`: your email.
3. Click **Deploy**. Every push to GitHub from VS Code deploys again automatically.

Vercel's free Hobby plan is for personal, non-commercial use. A tool for your business likely needs the Pro plan, so check Vercel's fair use guidelines.
