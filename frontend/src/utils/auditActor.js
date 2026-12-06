// A failed sign-in names its email as "sha256:<hex>" (backend/routers/auth.py `_email_digest`), never the address.
// The stored entry is not changed; the Audit Log page only stops showing the hash as if it were a person.
export const UNRECOGNISED_EMAIL = 'Unrecognised email';
export const isHashedActor = (value) => typeof value === 'string' && value.startsWith('sha256:');
