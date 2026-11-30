// What the Data Management page says when a /batch request fails (2026-11-30). Pure functions, so node --test can hold them.
//
// The server's own reason is always shown when it sent one as text. The cases this file exists for are the ones where it did not:
//   - a 404 with FastAPI's bare "Not Found": the backend this page talks to has no /batch routes, i.e. it was built from an older branch
//     (Render showed exactly this while it ran thea-dashboardedits b9e2be4, where the routes were mounted on the local practice server only);
//   - a 422 whose detail is a LIST of validation errors (a malformed month, a missing field): shown as text, never "[object Object]";
//   - a gateway page with no JSON body (Render's proxy answering 502/503/504): the step may still be running behind it;
//   - no answer at all (the browser's "Failed to fetch").

export const OLD_BACKEND =
  'This server has no monthly processing (it answered "Not Found"): its backend is an older build than this page. '
  + 'Redeploy the backend from branch kelvin-be, then reload this page. Nothing was loaded or changed.';

// One sentence end, whatever the server's text ends with: "Ask an admin." + "." used to read "Ask an admin..".
export function endSentence(text) {
  const t = String(text ?? '').trim();
  if (!t) return '';
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

export function batchErrorMessage(status, body, fallback) {
  const detail = body?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    if (status === 404 && detail.trim() === 'Not Found') return OLD_BACKEND;
    return endSentence(detail);
  }
  if (Array.isArray(detail) && detail.length) {
    const parts = detail.map((e) => {
      const where = Array.isArray(e?.loc) ? e.loc.filter((p) => p !== 'body' && p !== 'query').join('.') : '';
      return where ? `${where}: ${e?.msg ?? 'not accepted'}` : (e?.msg ?? 'not accepted');
    });
    return endSentence(`The request was not accepted: ${parts.join('; ')}`);
  }
  if (status === 404) return OLD_BACKEND;
  if (status === 502 || status === 503 || status === 504) {
    return `The server's gateway answered ${status} without a reason (the server may be waking up or busy). `
      + 'A step that was already started keeps running: reload this page in a minute to see where it stands.';
  }
  if (status === 401) return 'Your session has ended. Sign in again.';
  return endSentence(`${endSentence(fallback).replace(/\.$/, '')} (the server answered ${status})`);
}

export function networkErrorMessage(error) {
  const raw = error?.message ? ` (${error.message})` : '';
  return `The server could not be reached${raw}. It may be starting up: try again in a minute. Nothing was loaded or changed.`;
}
