# FindMyCareer v2

## What changed

1. Robust Sarvam response parsing. The old `choices[0].message.content` assumption caused the "no message content" crash.
2. If Sarvam fails, the interview still falls back instead of killing the flow.
3. 15-20 adaptive interview turns.
4. "Other / tell me in your own words" input on every question.
5. Robot companion uses a typewriter effect.
6. While Sarvam is generating, the UI shows a percentage and a tiny cyclist animation.
7. After the interview:
   - Your career
   - BuildMyLogic roadmap
   - Explore careers
8. Career result is generated from the actual interview transcript. It includes a primary hypothesis and adjacent directions.
9. Roadmap is project/evidence oriented.

## Setup

```bash
npm install
cp server/.env.example server/.env
```

Put the key in `server/.env`:

```env
SARVAM_API_KEY=...
SARVAM_MODEL=sarvam-105b
SARVAM_API_URL=https://api.sarvam.ai/v1/chat/completions
PORT=8787
```

Then:

```bash
npm run dev
```

Open http://localhost:5173

## Production deployment

The project is ready for Vercel: the Vite frontend is built as a static site and the two Express API endpoints are exposed as Vercel Functions under `/api`.

Add `SARVAM_API_KEY` in the Vercel project environment variables. `SARVAM_MODEL` and `SARVAM_API_URL` are optional and default to `sarvam-105b` and the Sarvam chat-completions endpoint. Never commit `server/.env` or any other `.env` file.

Without the API key, the app uses its built-in demo fallback so the deployed UI remains usable.

If your installed Sarvam API returns a different response shape, this server attempts several common shapes and logs the raw response prefix instead of failing with an unhelpful "no message content" error.


## UI polish in v2.1

- Replaced generic option glyphs with semantic outline icons:
  - product/build → chart/project icon
  - technical depth → brain icon
  - combination → lightning icon
  - people/problem → people icon
  - exploration/uncertainty → target icon
  - written/structured thinking → document icon
- Removed the blinking cursor from the robot's typewriter message.
