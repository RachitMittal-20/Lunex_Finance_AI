# Lunex

Lunex helps freelancers know what they can safely spend and who to chase for payment. The demo starts with sample data, needs no sign-up and keeps your changes in your own browser.

## Screens

- Today: what is left to spend until the next client is expected to pay
- Owed: who owes you, how late they usually pay, and a reminder you can send
- Activity: money in and out, and adding spending
- Plan: how long the money lasts
- Assistant: not built yet

## Run it

Needs Node 24.

```bash
npm install
npm run dev
```

Then open `http://localhost:5173`.

## Check it

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

The browser tests need Chromium once: `npx playwright install chromium`.

`npm start` serves the built app on `http://localhost:3001`.

## Where things are

```text
src/app         Routes and the frame around every screen
src/features    One folder for each screen
src/lib/money   The money rules, with no screen code
src/lib/store   The data every screen shares
src/ui          Shared visual pieces
server, api     Serving the built app, and a health check
e2e             Browser tests
```
