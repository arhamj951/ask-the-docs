# Ask the Docs (prototype)

**[Try the live demo](https://arhamj951.github.io/ask-the-docs/)**

Ask a question and get an answer drawn only from a set of help articles. Every claim links to the passage it came from, and when the articles don't cover something, it says so instead of guessing. It starts with sample articles for a made-up co-working space, and you can add your own.

![Ask the Docs: a question, an answer with a numbered citation, and a panel showing how each passage scored, with the cited one highlighted](docs/screenshot.png)

This is a prototype of grounded AI search. It's a standalone build, written from scratch.

## What you can do

- **Use your own articles.** Write them in the app, or drop several `.md` or `.txt` files on the page. They stay in your browser. Dropping an updated file with the same title updates the article.
- **Check any claim.** Select a citation and the article opens at the cited passage, highlighted. If the article has changed since, you see what the passage said at the time.
- **See how an answer was found.** The words searched for, the words skipped, the score of each passage and which words earned it, and which passages the answer cites.
- **Ask follow-ups.** "What about Flex members?" is understood from the question before it.
- **Copy an answer with its sources,** and undo anything you delete, clear or reset.
- **Keep going without the AI.** If it doesn't reply, the best matching passages are shown as the result, labelled as such.

## How it stays grounded

1. **Search first, in the browser.** Articles are split into paragraph-sized passages and ranked against the question with BM25, a classic search formula, plus a small stemmer so "cancellation" matches "cancel". No AI and no server are involved in this step.
2. **No match, no AI call.** If no word that matters in the question appears in the articles, the app says so right away. The model never gets the chance to fill the gap from general knowledge.
3. **The model sees only the top five passages,** numbered, and must cite the number after each fact. It's allowed to answer "not found".
4. **Code checks the citations.** Citations to passages that weren't sent are removed. An answer with no valid citation at all is treated as "not found" rather than shown. This proves a cited passage is real, not that the model read it correctly, which is why each citation opens its source.

## Two details worth a look

**Follow-ups that don't leak.** A follow-up borrows words from the earlier question at a lower weight. But if you ask about the weekend and then "What about parking?", and no article mentions parking, the search still finds nothing. The earlier topic isn't allowed to stand in for the new one. See `src/lib/retrieve.ts`.

**Search changes are measured.** `test/questions.ts` holds 19 questions with the passage that should come first, and 5 the articles don't cover. The first version of the search got 17 of the 19 right; the current one gets 18, and the test names the one it still misses. It is a small set written for the sample articles, so it guards against mistakes more than it proves general quality.

## Limits

- Search matches words, not meaning. "Dog" won't find an article that only says "pets". Embeddings alongside BM25 would be the next step.
- Articles can total 1 million characters, to stay within what browsers store for one site.
- The question, the matching passages and, for follow-ups, the last couple of answers are sent to the AI service. The rest of your articles never leave the browser.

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

React 19, TypeScript, Vite, Vitest, Cloudflare Workers AI (Llama 3.3 70B). No search library: BM25 and the stemmer are in `src/lib/search.ts`.

## License

MIT
