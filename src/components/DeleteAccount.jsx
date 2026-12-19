import { useState } from "react";
import Modal from "./Modal.jsx";
import { Download } from "./Icons.jsx";

// Erasing an account, for good. Offers a backup first and asks for the
// password, so it can't happen by a stray tap or on a borrowed phone.
export default function DeleteAccount({ onClose, onBackup, onDelete }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [backup, setBackup] = useState("");

  const getBackup = async () => {
    setErr("");
    try { await onBackup(); setBackup("Backup downloaded. Check it's in your downloads before you go on."); }
    catch (e) { setBackup(""); setErr("Couldn't make a complete backup. Check your connection and try again."); }
  };
  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try { await onDelete(password); } // on success the sign-in page takes over
    catch (e) { setErr(e.unsure ? e.message : `Nothing was deleted. ${e.message || "Something went wrong."}`); setBusy(false); }
  };
  const close = () => { if (!busy) onClose(); };

  return (
    <Modal title="Delete my account" onClose={close}>
      <p style={{ margin: "0 0 10px" }}>This erases everything: every day you've logged, your Index, tests, dose history, plans, saved reports, and your sign-in.</p>
      <p style={{ margin: "0 0 14px" }}><b>It can't be undone.</b> If you might want any of it later, save a copy first.</p>
      <button type="button" className="btn ghost" onClick={getBackup} disabled={busy}><Download size={14} /> Download a backup</button>
      {backup && <p className="hint" role="status">{backup}</p>}
      <form onSubmit={submit} style={{ marginTop: 18 }}>
        <label className="ht-field">Your password, to confirm it's you
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => { setPassword(e.target.value); setErr(""); }} disabled={busy} />
        </label>
        {err && <p className="warn" role="alert">{err}</p>}
        <div className="day-actions">
          <button className="btn danger" type="submit" disabled={busy || !password}>{busy ? "Deleting…" : "Delete everything"}</button>
          <button type="button" className="ht-link" onClick={close} disabled={busy}>Keep my account</button>
        </div>
      </form>
    </Modal>
  );
}
