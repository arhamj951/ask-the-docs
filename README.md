# Ask the Docs (prototype)

**[Try the live demo](https://arhamj951.github.io/ask-the-docs/)**

Ask a question about an organisation and get an answer drawn only from its own help articles. Every claim links to the passage it came from, and when the articles don't cover something, it says so instead of guessing. You can paste in your own articles and try it on those.

![Ask the Docs: a question, an answer with a numbered citation, and the passages the AI was given, with the cited one highlighted](docs/screenshot.png)

This is a prototype of grounded AI search. It's a standalone build, written from scratch.

## How it stays grounded

1. **Search first, in the browser.** Articles are split into paragraph-sized passages and ranked against the question with BM25, a classic search formula, plus a tiny stemmer so "booking" matches "book". No AI and no server are involved in this step.
2. **No match, no AI call.** If nothing in the articles relates to the question, the app says so right away. The model never gets the chance to fill the gap from general knowledge.
3. **The model sees only the top passages,** numbered, and must cite the number after each fact. It's allowed to answer "not found".
4. **Code checks the citations.** Citations to passages that weren't sent are removed. An answer with no valid citation at all is treated as "not found" rather than shown. You can see exactly which passages were sent and which were cited.

## What would come next

This is a prototype. A production version would add embeddings alongside BM25 for questions phrased very differently from the articles, an evaluation set of real questions with known answers, and feedback buttons on each answer.

## Run it yourself

```sh
npm install
npm run dev      # http://localhost:5173
npm test
```

The AI runs on a small Cloudflare Worker using the free Workers AI tier (`worker/`), with JSON mode for a fixed reply shape. To use your own:

```sh
cd worker && npx wrangler deploy
VITE_AI_URL=https://<your-worker>.workers.dev npm run dev
```

Add your site's address to `ALLOWED` in `worker/src/index.js`.

## Stack

React 19, TypeScript, Vite, Vitest, Cloudflare Workers AI (Llama 3.3 70B). No search library: BM25 and the stemmer are about 50 lines.

## License

MIT
