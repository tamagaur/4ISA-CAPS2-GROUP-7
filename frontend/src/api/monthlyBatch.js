import { apiFetch as rawApiFetch } from '../auth';
import { cachedRequest, peekCache } from './cache';
import { batchErrorMessage, networkErrorMessage } from '../utils/batchErrors';
import { startTogether } from '../utils/batchPage';

// A request that never got an answer says so in words (2026-11-30); a sign-out on 401 is still apiFetch's.
async function apiFetch(path, options) {
  try {
    return await rawApiFetch(path, options);
  } catch (e) {
    // Only "no answer" (fetch's TypeError) is reworded; apiFetch's own errors (an expired session) keep their words.
    if (!(e instanceof TypeError)) throw e;
    const error = new Error(networkErrorMessage(e));
    error.code = 'network';
    throw error;
  }
}

// Monthly Data Processing (backend/routers/monthly_batch.py). GET /batch/status answers { enabled: false } where no database is named.

// A refusal keeps the backend's code and what it sent with it, so the page can
// tell a blocked run from any other failure.
async function readJson(res, fallback) {
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(batchErrorMessage(res.status, body, fallback));
    error.status = res.status;
    error.code = body?.code;
    error.checks = body?.checks;
    error.decisions = body?.decisions;
    throw error;
  }
  return body;
}

// How long the page's last three answers are kept for the next visit. Only these three GETs ask api/cache.js to keep an answer; every other page
// keeps the cache's own rule (nothing kept: a figure on screen is what the database held when the page opened). Here a kept answer is shown at
// once and read again at the same moment, and the page's buttons stay off until the new answer is in (MonthlyBatchPanel `refreshing`).
export const BATCH_KEEP_MS = 10 * 60 * 1000;
const STATUS_KEY = '/batch/status';
const CHECKLIST_KEY = '/batch/checklist';
const RUNS_KEY = '/batch/runs?limit=10';
const withMonth = (key, month) => (month ? `${key}${key.includes('?') ? '&' : '?'}month=${encodeURIComponent(month)}` : key);

// Always a real request (force), and the answer is kept for the next visit's peek. Invalidating the cache (a load or a rollback ends) drops it.
const asked = (key, fetcher) => cachedRequest(key, fetcher, { ttlMs: BATCH_KEEP_MS, force: true });

async function fetchStatus() {
  const res = await apiFetch('/batch/status');
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(batchErrorMessage(res.status, body, 'The status of monthly processing could not be read.'));
    error.status = res.status;
    error.code = body?.code;
    throw error;
  }
  return body;
}

// The panel's status, null when the server names no database to process ({ enabled: false }), or { error } when the
// status could not be read (a timeout, a 5xx, a refusal), with the server's own reason. Until 2026-11-17 every failure read
// as "not available", so a slow or failing server looked like a server with no database.
export async function getBatchAvailable() {
  try {
    const body = await asked(STATUS_KEY, fetchStatus);
    return body?.enabled ? body : null;
  } catch (e) {
    return { error: e?.message || networkErrorMessage(e), status: e?.status, code: e?.code };
  }
}

// Read again after each step: a real request whose answer is kept too, so the next visit never shows less than this page last saw.
export async function getBatchStatus(month) {
  return asked(withMonth(STATUS_KEY, month), async () => readJson(await apiFetch(withMonth('/batch/status', month)), 'Could not read where the batch stands.'));
}

// Where the month stands, check by check. Reads only. Without a month the server answers for the month in play, so it can be asked at the
// same moment as the status (the page does).
export async function getBatchChecklist(month) {
  return asked(withMonth(CHECKLIST_KEY, month), async () => readJson(await apiFetch(withMonth('/batch/checklist', month)), 'Could not read the checklist.'));
}

// The newest loads and rollbacks with their stage timing, newest first.
export async function getBatchRuns(limit = 10) {
  const key = limit === 10 ? RUNS_KEY : `/batch/runs?limit=${limit}`;
  return asked(key, async () => readJson(await apiFetch(`/batch/runs?limit=${limit}`), 'Could not read the earlier runs.'));
}

// What the last visit kept, or null when nothing usable is kept (no status, or the server named no database to process). Synchronous, so the page
// can draw on its first frame. The three answers are separate entries: any one may be missing.
export function peekBatchPage() {
  const status = peekCache(STATUS_KEY);
  if (!status?.enabled) return null;
  return { status, checklist: peekCache(CHECKLIST_KEY) ?? null, runs: peekCache(RUNS_KEY) ?? null };
}

// The page's three reads, started at the same moment. None waits for another. Each promise settles on its own: the status as getBatchAvailable
// answers it, the other two with their answer or their error.
export function startBatchPage() {
  const settle = (promise) => promise.then((value) => ({ value }), (error) => ({ error }));
  return startTogether({
    status: () => getBatchAvailable(),
    checklist: () => settle(getBatchChecklist()),
    runs: () => settle(getBatchRuns(10)),
  });
}

export async function getBatchJob() {
  return readJson(await apiFetch('/batch/job'), 'Could not read the running step.');
}

export async function getBatchFeedback(cycle) {
  return readJson(await apiFetch(`/batch/feedback?cycle=${encodeURIComponent(cycle)}`), 'Could not read the feedback report.');
}

export async function uploadBatchFile(month, kind, file) {
  const form = new FormData();
  form.append('month', month);
  form.append('kind', kind);
  form.append('file', file);
  // Through apiFetch (2026-11-13), which leaves a FormData body's Content-Type to the browser (the multipart boundary):
  // an expired session is caught before the upload is sent and a 401 signs out, as for every other request.
  const res = await apiFetch('/batch/files', { method: 'POST', body: form });
  return readJson(res, 'The file could not be uploaded.');
}

const post = async (path, body, fallback) => readJson(
  await apiFetch(path, { method: 'POST', body: JSON.stringify(body) }),
  fallback,
);

export const generatePracticeMonth = (month) => post('/batch/practice-month', { month }, 'Could not generate practice sales.');
export const validateBatch = (month) => post('/batch/validate', { month }, 'Could not start the validation.');
export const signoffBatch = (month) => post('/batch/signoff', { month }, 'The file could not be approved.');
export const runBatch = (month, calendarFactor, acceptWaiting = false) => post(
  '/batch/run',
  { month, calendar_factor: calendarFactor, accept_waiting: acceptWaiting },
  'Could not start the batch.',
);
// Puts the system back to before `month` was loaded (admin only: data.rollback). Also removes every month loaded after it.
export const rollbackMonth = (month) => post('/batch/rollback', { month, confirm: true }, 'Could not start the rollback.');
export const closeBatch = (month, calendarFactor, expectPlanPieces) => post(
  '/batch/close',
  { month, calendar_factor: calendarFactor, expect_plan_pieces: expectPlanPieces },
  'Could not close the month.',
);

// The live page's file list for a month: the files, what is missing, why Run analytics cannot start, and the reminder (2026-11-30).
export async function listBatchFiles(month) {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  return readJson(await apiFetch(`/batch/files${query}`), 'Could not read the uploaded files.');
}

export async function removeBatchFile(month, fileId) {
  const path = `/batch/files/${fileId.split('/').map(encodeURIComponent).join('/')}?month=${encodeURIComponent(month)}`;
  return readJson(await apiFetch(path, { method: 'DELETE' }), 'The file could not be removed.');
}

