# Demo guide

## Start the environment

Run from the repository root in the first terminal.

```sh
npm ci
cp -n .env.example .env
npm run db:local
```

In a second terminal, set `MONGODB_URI=mongodb://127.0.0.1:27028/?replicaSet=commerceLocal` and `MONGODB_DB_NAME=demo_commerce` in `.env`. Run `openssl rand -hex 32` twice and assign the two distinct values to `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. Use a fresh `demo_` database for a clean walkthrough.

```zsh
read "BOOTSTRAP_ADMIN_EMAIL?Administrator email: "
read -s "BOOTSTRAP_ADMIN_PASSWORD?Administrator password: "
echo
BOOTSTRAP_ADMIN_EMAIL="$BOOTSTRAP_ADMIN_EMAIL" \
  BOOTSTRAP_ADMIN_PASSWORD="$BOOTSTRAP_ADMIN_PASSWORD" npm run db:bootstrap
unset BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_PASSWORD
DEMO_INDUSTRY=fashion npm run db:demo
npm run dev
```

Open [admin](http://localhost:5174), the [storefront](http://localhost:5173) and [API readiness](http://localhost:4000/api/v1/ready). From another terminal, run `npm run verify:health` to check the running services. Repeat demo seeding preserves existing records. Choose a fresh database for the electronics or grocery preset. Atlas requires independent configuration and verification.

Optional `DEMO_CUSTOMER_PASSWORD` enables sign-in as `demo-shopper-1@example.test` on the initial seed when the password meets the normal length rules. Use a fresh demo database if you want to seed with a different demo customer credential. Alternatively, create a fresh customer from the storefront.

## Ten-minute walkthrough

1. **0–2 min.** In the admin, inspect **Attributes**, **Categories**, and **Products**. Use the Products editor to set price, inventory metadata, media and SEO. On a variable product, set the base SKU and choose configured selection attributes in **Variants**.
2. **2–3 min.** In **Inventory**, locate the sellable SKU by searching for its exact value. Adjust available stock at an active warehouse. Review the movement history.
3. **3–5 min.** In **Themes**, choose or edit a preset and publish it. In **Page builder**, edit the homepage, save the draft, check that the public page is unchanged, then publish. Use the version picker to restore an older draft without changing the public page.
4. **5–7 min.** From a customer browser, open [a seeded variable product](http://localhost:5173/products/demo-fashion-05), choose a variant and add it to the cart. Enter a fictional Indian delivery address and coupon `DEMO10`. Review the server quote and choose mock payment. You can intentionally fail and retry it.
5. **7–9 min.** Open the resulting order in admin. Move it through processing, packed and shipped. Enter a fictional tracking reference. The shopper can refresh the order to see the new status. The stock reservation is consumed on shipment. Guest order lookup remains available in the checkout tab.
6. **9–10 min.** Return to Dashboard or Reports and select today's date. Compare net settled revenue and order counts. Open **Roles and permissions** to create a limited role, then assign it to an ordinary staff account and sign in separately to check access.
