import React from "react";
import ReactDOM from "react-dom/client";
import HealthTracker from "./App.jsx";
import "./index.css";
import { registerSW } from "virtual:pwa-register";

// Installs the service worker that makes the site installable and keeps the
// app's files on the device. A new build replaces the old one:
//  - A home-screen app is usually resumed, not reopened, and a resume
//    doesn't check for updates. So it checks whenever the app comes back on
//    screen, and every 30 minutes while open.
//  - When a new version has arrived: if the app was opened or brought back
//    in the last few seconds, it reloads straight into it. Otherwise it never
//    pulls the screen out from under someone mid-entry: it shows an
//    "Update" bar (App.jsx), and reloads the next time the app comes back.
let reg = null;
let shownAt = Date.now();
let waiting = false;
const check = () => { try { reg && reg.update(); } catch (e) {} };
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (waiting) return window.location.reload();
  shownAt = Date.now();
  check();
});
registerSW({
  immediate: true,
  onRegisteredSW(_url, r) { reg = r; setInterval(check, 30 * 60 * 1000); },
  onNeedReload() {
    if (document.visibilityState !== "visible" || Date.now() - shownAt < 8000) return window.location.reload();
    waiting = true;
    window.dispatchEvent(new Event("pathways:update-ready"));
  },
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <HealthTracker />
  </React.StrictMode>
);
