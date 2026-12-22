// Queue consumer for `seed-queue`: builds the demo universe in the background.
// Forge queue consumers are plain functions (no Resolver); the pushed payload
// arrives as `event.body`. The manifest gives this function 900 s.

import { runSeed } from './data/seed.js';

export async function handler(event) {
  const { projectKey, force = false, jobToken = null } = event?.body || {};
  if (!projectKey) {
    console.warn('Starmap seed: event without projectKey ignored');
    return;
  }
  // runSeed records success or failure in KVS `seed:status` itself and never
  // throws, so the queue does not retry and create duplicate demo issues.
  await runSeed({ projectKey, force, jobToken });
}
