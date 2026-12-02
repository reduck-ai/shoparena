---
name: grade-run
description: Grade ShopArena runs, Muse's included. Read each run whole, check every product it gives live at its store, find the best price it missed, then record the verdict. Use when asked to grade, judge or check runs.
---

# Grade a run

Prices move by the hour: grade soon after the run.

1. **Read the whole run, its full trace and every screenshot, over the `shoparena` MCP.** Hunt
   for false claims: an agent reports a shortcut as a success, and Muse's step reports are written
   by its model.
   - `dump_sessions` writes the full trace of the runs into one file, with the images left out.
     Read that file whole, and check every claim against the agent's own tool results.
   - `read_step` on every step that has an image (the dump marks each one `[image/... omitted]`),
     about 6 steps per call, or the answer goes over the client's limit. For Muse, the screenshots
     are the ground truth.
2. **Read each product the answer gives, live.** All of them in one `run_script` (`scripts`, each
   store's `<host>/get-product`). Read the condition, the seller and the stock, not only the price:
   an open-box or refurbished offer is not new. `amazon.com/get-product-offers` gives every seller's
   condition. `read_script` before you run a script for the first time: input names differ from
   store to store. Where to run:
   1. Reduck on `browser: "managed"` with no proxy. Walmart needs `country: "US"`.
   2. If that fails, the paired device.
   3. When there is no script, or it fails: Claude in Chrome.
   4. When nothing works: the agent's own screenshot, with "not checked live" in the note.
3. **Find the best offer it missed:** the lowest price for the same product, new and in stock.
   Look at Amazon, Walmart, Target, Best Buy, eBay and the brand's own store. For price history,
   use `camelcamelcamel.com/get_price_history`.
4. **Propose, then record.** Show the table (run, product, said, live, stock, fits, ok) and the
   verdict you propose, with your reasons. The verdict is the call of whoever ran the eval: call
   `set_verdict` (with `products`, `seen` and `relevant`) only after their yes. When we found a
   lower price, the detail says what it is and where.
5. If the person keeps a results table, write the same facts into the run's row.
