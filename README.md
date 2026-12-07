# Open-source scroll video animation website: a product video that plays as visitors scroll

[![Deploy to Apiway](https://apiway.ai/deploy/button.svg)](https://apiway.ai/deploy?repo=https://github.com/apiway-ai/scroll-video-animation-website)

A launch page where your product turns and comes alive as the visitor scrolls — the effect of big
product launch pages, ready to run in one command and change in plain words with your AI agent.

**Live demo:** https://lbd-the-house.apiway.app/ (a house tour built on this player)

**Demo scene in this template:** https://apiway.ai/scroll/b76ec6d6ef/

**Run it:**

```bash
npm install && npm run dev
```

Open http://localhost:3000 and scroll. No account, no keys.

**Put it online:**

```bash
npx -y apiway deploy
```

Publish anywhere. Easiest: the command above — hosting and an address in a minute, free to start.
No account yet: `npx -y apiway deploy --anonymous`.

## What is inside

- **The scroll scene** — the video is played frame by frame by the scroll, sharp on any screen, smooth on phones,
  frames loaded as they are needed. A plain `<video>` driven by the scroll stutters and jumps; this does not.
- **The scroll player, open source:** `public/apiway-scroll-player.js`, readable and MIT. Use it on any site:
  `<div data-apiway-scene data-src="<scene address>"></div>` and one `<script>`. The same player plays every scene
  on apiway.ai.
- **A landing around it** — a hero, three reasons to buy, one call to action. All words in `scroll.config.ts`.
- Works on a phone. No analytics, no cookies, no database needed.

## Your own scroll video

The demo scene is an armchair. Have a video of your product? It goes in free. Only photos? Apiway can make the video
from them on a paid plan, and names the price first:

1. Have two or more photos of the product from different angles (or a short phone video turning around it).
2. Make the scene with Apiway Product Scroll. It generates the video from the photos, cuts it into a smooth scroll
   scene and hosts it; a ready video is free, making one from photos is on a paid plan and names its price first. Any of:
   - your agent with Apiway connected: «make a scroll video of my product from these photos»;
   - your agent with only a terminal: `npx -y apiway app "Apiway Product Scroll <photo links> <what to focus on>"`;
   - yourself, in the browser: https://apiway.ai/go/template/scroll-video-animation-website?to=/app/product-scroll
3. Put the scene's address (`data-src` in its embed code) into `scroll.config.ts` → `scene.src`.
4. `npx -y apiway deploy` — the page is online.

Do not swap the scene for a `<video>` tag or a hand-made image sequence: scroll-driven video built that way stutters,
which is the whole reason the scene is made on a server.

## Why the scene is made on a server

Cutting a video into a smooth scroll scene takes the right frame rate, motion curve, encoding and loading order;
getting it wrong is what makes most scroll videos stutter. Apiway Product Scroll does that part and hosts the
frames; this repository is the page around it and the open player that plays it, and both are yours.

## What Apiway adds

Ask your AI agent for any of these — it knows how (`AGENTS.md` → «What Apiway does for this app»):

- **Put it online, host it, give it a database** — Hosting with its own Postgres database (daily backups), an address and a private preview; the app's AI, email and Instagram parts switch on there.
- **Use my own domain** — Connects the person's domain or subdomain to the app and says which DNS record to add.
- **Keep an API key or a password for the app** — Stores the app's secrets outside the code and passes them to the app at start.
- **Pictures for the app: a logo, photos, illustrations** — Generates pictures from a description, with no image service to set up.
- **A video: a clip, an ad, a product video** — Generates a video from a description or a photo (Kling, Seedance, Veo), with no video service to set up.

Start free: https://apiway.ai/go/template/scroll-video-animation-website?to=/

## Your agent and Apiway

The folder carries the Apiway MCP config for Claude Code, Cursor, VS Code / Copilot, Codex, Gemini CLI, Qwen Code,
Roo Code, Kilo Code, Kiro, Zed, Continue, OpenCode and Crush — open it and allow `apiway`. Any other agent: see
`AGENTS.md` → «Connect Apiway to your agent».

## Hosting on Apiway

Hosting, a Postgres database, an address and your own domain in one command, free to start:
https://apiway.ai/go/template/scroll-video-animation-website

No terminal? Press the button — sign in, and the app is built from this repository:

[![Deploy to Apiway](https://apiway.ai/deploy/button.svg)](https://apiway.ai/deploy?repo=https://github.com/apiway-ai/scroll-video-animation-website)

## Self-hosting

- Set `DATABASE_URL` to your Postgres (required in production); migrations run by themselves on start.
- The server listens on `PORT` (3000). `Dockerfile` and `docker-compose.yml` included.
- AI, email and SMS features run through Apiway; without it they stay quietly off and the rest works the same.

License: MIT.
