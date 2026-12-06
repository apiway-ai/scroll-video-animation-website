# Open-source scroll video animation website: a product video that plays as visitors scroll

A launch page where your product turns and comes alive as the visitor scrolls — the effect of big
product launch pages, ready to run in one command and change in plain words with your AI agent.

**Live demo:** https://apiway.ai/scroll/b76ec6d6ef/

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
- **A landing around it** — a hero, three reasons to buy, one call to action. All words in `scroll.config.ts`.
- Works on a phone. No analytics, no cookies, no database needed.

## Your own scroll video

The demo scene is an armchair. To make one of your product:

1. Have photos or a short video of the product (a phone video turning around it is enough).
2. Ask your agent with Apiway connected: «make a scroll video of my product from these photos». It calls Apiway
   Product Scroll, which turns them into a scroll scene — or do it yourself at https://apiway.ai/product-scroll.
3. Put the scene's address into `scroll.config.ts` → `scene.src`.

## Why the scene is made on a server

Cutting a video into a smooth scroll scene takes the right frame rate, motion curve, encoding and loading order;
getting it wrong is what makes most scroll videos stutter. Apiway Product Scroll does that part and hosts the
frames; this repository is the page around it, and it is all yours.

## Your agent and Apiway

The folder carries the Apiway MCP config for Claude Code, Cursor, VS Code / Copilot, Codex, Gemini CLI, Qwen Code,
Roo Code, Kilo Code, Kiro, Zed, Continue, OpenCode and Crush — open it and allow `apiway`. Any other agent: see
`AGENTS.md` → «Connect Apiway to your agent».

## Hosting on Apiway

Hosting, a Postgres database, an address and your own domain in one command, free to start:
https://apiway.ai/go/template/scroll-video-animation-website

## Self-hosting

- Set `DATABASE_URL` to your Postgres (required in production); migrations run by themselves on start.
- The server listens on `PORT` (3000). `Dockerfile` and `docker-compose.yml` included.
- AI, email and SMS features run through Apiway; without it they stay quietly off and the rest works the same.

License: MIT.
