# LCC Alerts

One page for Little Cottonwood Canyon, Utah: Alta interlodge, SR-210, weather and webcams. A Cloudflare Worker serves the page and reads the live sources.

## Deploy

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**.
2. Select **GitHub** and pick `LCC-Alerts`. Keep the project name `lcc-alerts`, because it must match `wrangler.jsonc`.
3. Leave the build command empty. The deploy command is `npx wrangler deploy`.
4. Select **Save and Deploy**.

Each push to `main` then deploys again.

## How interlodge is decided

The Worker reads the Road Status and Alert Bar on alta.com and the UDOT Cottonwoods posts, at most once every 15 seconds in each running copy. `src/interlodge.js` holds the wording rules. The newest official statement wins. With no statement the page says NOT REPORTED, because a new order can be missing from these sources.

@AltaCentral on X is the Town of Alta dispatch account. To read it in the page, add a Worker secret with the name `X_BEARER_TOKEN` (paid X API). Never put the token in this repository.

## Local test

```
npm test
npm run dev
```

Then open http://127.0.0.1:8787. Node 22 or later is necessary.
