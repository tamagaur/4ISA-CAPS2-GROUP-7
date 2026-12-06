// Data Management's page logic that needs no browser (so node --test reads it): when the buttons are off, and how the page's reads start.
// No imports on purpose.

// The Load (Run analytics), Validate, Rollback, upload, remove and Close buttons are off while a step runs, while one of this page's own requests
// is in flight, and while the page still shows an answer the server has not confirmed (`refreshing`): nobody acts on old status.
export function inputsAreLocked({ running = false, busy = false, refreshing = false } = {}) {
  return Boolean(running || busy || refreshing);
}

// The page's reads that say where the month stands. The runs list is a reading aid for the timing table, never a reason to hold a button off.
export function isRefreshing(pending) {
  return Boolean(pending?.status || pending?.checklist);
}

// Starts every read before any of them is waited on, so none waits for another. `reads` is { name: () => Promise }; the answer is { name: Promise }
// in the same order.
export function startTogether(reads) {
  const started = {};
  for (const [name, read] of Object.entries(reads)) started[name] = read();
  return started;
}
