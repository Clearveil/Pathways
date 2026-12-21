// Offline: a copy of the signed-in person's data kept on this device, so the
// app opens and works with no signal. It's filed under their account id,
// replaced after every successful sync, and removed when they sign out.
//
// Changes made offline are not written here. They go to unsynced.js (also
// per account), and are merged in and saved once the database answers.
import { KEY } from "./utils.js";
import { supabase } from "./supabase.js";

const COPY = `${KEY}:offline`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

export const offline = {
  // { data, syncedAt, profile, reports } or null. syncedAt: when the data
  // last matched the database (offline changes update data, not this).
  read: (user) => read(`${COPY}:${user}`),
  // A full phone (storage quota) just means no offline copy this time.
  write(user, patch) {
    try {
      const cur = this.read(user) || {};
      const { changes, ...data } = patch.data || {};
      localStorage.setItem(`${COPY}:${user}`, JSON.stringify({ ...cur, ...patch, ...(patch.data ? { data: { ...data, changes: changes || cur.data?.changes || [] } } : {}) }));
      return true;
    } catch (e) { return false; }
  },
  // Signing out leaves no health data behind in this browser.
  clearAll: () => Object.keys(localStorage).filter((k) => k.startsWith(COPY)).forEach((k) => localStorage.removeItem(k)),
};

// The sign-in Supabase keeps in this browser, read directly. With no signal,
// Supabase can't refresh it once its hour-long access pass runs out, and so
// reports no session at all, though it hasn't signed anyone out. This lets
// the app still know whose offline copy to show. It's never used to reach
// the database: that always goes through Supabase, which refreshes properly
// once the signal is back, or signs the person out if the sign-in is no
// longer valid.
export function savedSignIn() {
  try {
    const key = supabase?.auth?.storageKey;
    const s = key && JSON.parse(localStorage.getItem(key));
    return s?.user?.id && s.refresh_token ? { user: { id: s.user.id, email: s.user.email || "" }, offline: true } : null;
  } catch (e) { return null; }
}
