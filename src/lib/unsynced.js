// Changes that couldn't reach the database, kept on this device until they
// can. Each person's are filed under their own account id, so on a shared
// device nobody is ever handed someone else's health data.
import { KEY } from "./utils.js";

const DATA = `${KEY}:unsynced`;
const DOSES = `${KEY}:unsyncedDoses`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) {} };

export const unsynced = {
  data: (user) => read(`${DATA}:${user}`),
  setData: (user, d) => write(`${DATA}:${user}`, d),
  doses: (user) => read(`${DOSES}:${user}`) || [],
  setDoses: (user, list) => write(`${DOSES}:${user}`, list.length ? list : null),

  // Before 2026-12-19 these were saved without a name on them. Hand them over
  // only if they share rows with this account, which proves whose they are.
  // Anything else stays where it is: not shown to anyone, not deleted.
  claimOld(user, account, merge) {
    const lists = ["entries", "foods", "interventions", "meals", "workouts"];
    const mine = new Set(lists.flatMap((k) => (account[k] || []).map((r) => r.id)));
    const old = read(DATA);
    if (old && lists.some((k) => (old[k] || []).some((r) => mine.has(r.id)))) {
      const have = this.data(user);
      this.setData(user, have ? merge(old, have) : old);
      write(DATA, null);
    }
    const oldDoses = read(DOSES) || [];
    const yours = oldDoses.filter((r) => mine.has(r.interventionId));
    if (yours.length) {
      const have = this.doses(user);
      this.setDoses(user, [...have, ...yours.filter((r) => !have.some((x) => x.id === r.id))]);
      const rest = oldDoses.filter((r) => !yours.includes(r));
      write(DOSES, rest.length ? rest : null);
    }
  },
};

// Wipes what Pathways keeps in this browser, after an account is erased.
// Another person's unsaved changes are theirs, so those stay. With no user
// id (browser-only mode) everything goes.
export const clearDevice = (user) => {
  const keep = (k) => user && k.startsWith(DATA) && !k.endsWith(`:${user}`);
  Object.keys(localStorage)
    .filter((k) => (k.startsWith(KEY) || k.startsWith("pathways:") || /^sb-.*-auth-token/.test(k)) && !keep(k))
    .forEach((k) => localStorage.removeItem(k));
};
