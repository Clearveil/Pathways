// Browser-only storage. Used when the app runs in "localonly" mode
// (npm run dev:local) so the UI can be worked on without a Supabase account.
// Same three functions and signatures as the Supabase store.
import { KEY, migrate } from "./utils.js";

// Wipes everything Pathways keeps in this browser. Used after an account is
// erased, so nothing is left for the next person who signs in here.
export const clearDevice = () => {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(KEY) || k.startsWith("pathways:") || /^sb-.*-auth-token/.test(k))
    .forEach((k) => localStorage.removeItem(k));
};

export const localStore = {
  async load() {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = migrate(JSON.parse(raw));
    d.changes = await this.loadChanges();
    d.doseChanges = await this.loadDoseChanges();
    return d;
  },
  async loadDoseChanges() { try { return JSON.parse(localStorage.getItem(`${KEY}:doseChanges`)) || []; } catch (e) { return []; } },
  async addDoseChange(r) { const all = await this.loadDoseChanges(); if (!all.some((x) => x.id === r.id)) localStorage.setItem(`${KEY}:doseChanges`, JSON.stringify([...all, r])); return true; },
  async saveAll(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  },
  async loadChanges() { try { return JSON.parse(localStorage.getItem(`${KEY}:changes`)) || []; } catch (e) { return []; } },
  async listReports() { try { return JSON.parse(localStorage.getItem(`${KEY}:reports`)) || []; } catch (e) { return []; } },
  async saveReport(r) { const all = await this.listReports(); localStorage.setItem(`${KEY}:reports`, JSON.stringify([{ ...r, createdAt: new Date().toISOString() }, ...all])); return true; },
  async profile() { try { return JSON.parse(localStorage.getItem(`${KEY}:profile`)) || { plan: "free" }; } catch (e) { return { plan: "free" }; } },
  async updateProfile(patch) { const cur = await this.profile(); localStorage.setItem(`${KEY}:profile`, JSON.stringify({ ...cur, ...patch })); return true; },
  // No real account here, so any password is accepted.
  async deleteAccount() { clearDevice(); return true; },
  async pref(k, v) {
    if (v === undefined) return localStorage.getItem(`${KEY}:${k}`);
    localStorage.setItem(`${KEY}:${k}`, v);
    return v;
  },
};
