// Cloudflare (OpenNext) build settings for the Africell Aba website.
// Caching uses Workers KV only (free plan): pages refresh every 5 minutes (ISR) and
// /api/revalidate?secret=... clears the "catalogue" and "site-settings" tags at once.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import kvNextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/kv-next-tag-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

export default {
  ...defineCloudflareConfig({
    // TEMPORARY (first deploy only): the page cache is off so the first deploy can create the KV namespaces.
    // incrementalCache: kvIncrementalCache,
    tagCache: kvNextTagCache,
    queue: memoryQueue,
  }),
  // "npm run build" runs the Cloudflare build (so the dashboard default works);
  // the plain Next.js build it wraps is "npm run build:next".
  buildCommand: "npm run build:next",
};
