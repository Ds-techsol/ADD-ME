import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, DELTA_RULES } from "./config.js";
import "./style.css";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = (s) => document.querySelector(s);
const app = $("#app");

const DB_NAME = "add-me-local";
const STORE = "transactions";
let unlockedAt = Date.now();
let inactivityTimer;
let localPinHash = localStorage.getItem("addme_pin_hash");

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "localId" });
        store.createIndex("status", "status");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function saveLocal(tx) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readwrite").objectStore(STORE).put(tx);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
async function deleteLocal(localId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readwrite").objectStore(STORE).delete(localId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
async function getAllLocal() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function hashPin(pin, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" }, material, 256);
  return { salt: bytesToHex(salt), hash: bytesToHex(new Uint8Array(bits)) };
}
function bytesToHex(bytes) { return [...bytes].map(b => b.toString(16).padStart(2, "0")).join(""); }
function hexToBytes(hex) { return new Uint8Array(hex.match(/.{2}/g).map(x => parseInt(x, 16))); }
function resetLockTimer() {
  clearTimeout(inactivityTimer);
  unlockedAt = Date.now();
  inactivityTimer = setTimeout(lockScreen, 5 * 60 * 1000);
}
function lockScreen() {
  renderPinScreen("Déverrouiller ADD ME");
}
["click", "touchstart", "keydown"].forEach(ev => document.addEventListener(ev, () => {
  if ($("#dashboard")) resetLockTimer();
}, { passive: true }));

function renderPinScreen(title = "Bienvenue sur ADD ME") {
  app.innerHTML = `
    <main class="auth">
      <div class="brand"><img src="/logo.svg" alt="ADD ME"><h1>ADD ME</h1><p>${title}</p></div>
      <form id="pin-form" class="panel">
        <label for="pin">${localPinHash ? "Entre ton PIN à 6 chiffres" : "Crée ton PIN à 6 chiffres"}</label>
        <input id="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="••••••" required />
        <button class="primary" type="submit">Continuer</button>
        <p id="auth-message" class="muted">Garde ton PIN confidentiel.</p>
      </form>
    </main>`;
  $("#pin-form").addEventListener("submit", async e => {
    e.preventDefault();
    const pin = $("#pin").value.trim();
    const msg = $("#auth-message");
    if (!/^\d{6}$/.test(pin)) { msg.textContent = "Le PIN doit contenir exactement 6 chiffres."; return; }
    if (!localPinHash) {
      const result = await hashPin(pin);
      localStorage.setItem("addme_pin_hash", JSON.stringify(result));
      localPinHash = JSON.stringify(result);
      renderDashboard();
      return;
    }
    const lockedUntil = Number(localStorage.getItem("addme_lock_until") || 0);
    if (Date.now() < lockedUntil) {
      msg.textContent = `Trop d'essais. Réessaie dans ${Math.ceil((lockedUntil - Date.now()) / 1000)} s.`;
      return;
    }
    const saved = JSON.parse(localPinHash);
    const result = await hashPin(pin, saved.salt);
    if (result.hash !== saved.hash) {
      const fails = Number(localStorage.getItem("addme_pin_fails") || 0) + 1;
      localStorage.setItem("addme_pin_fails", String(fails));
      if (fails >= 5) {
        localStorage.setItem("addme_lock_until", String(Date.now() + 60000 * Math.min(fails - 4, 30)));
        msg.textContent = "Trop d'essais. Patiente une minute.";
      } else {
        msg.textContent = `PIN incorrect. Il te reste ${5 - fails} essai(s).`;
      }
      return;
    }
    localStorage.removeItem("addme_pin_fails");
    localStorage.removeItem("addme_lock_until");
    renderDashboard();
  });
}

const fmt = (n) => `${Number(n).toLocaleString("fr-FR")} FCFA`;
function getCachedBalance() {
  try { return JSON.parse(localStorage.getItem("addme_balance") || "null"); } catch { return null; }
}
async function fetchBalance() {
  const { data, error } = await supabase.from("balance_accounts").select("electronic_balance, cash_balance").maybeSingle();
  if (error || !data) return null;
  const b = { electronic: Number(data.electronic_balance), cash: Number(data.cash_balance), at: Date.now() };
  localStorage.setItem("addme_balance", JSON.stringify(b));
  return b;
}
function pendingSums(rows) {
  return rows.filter(r => r.status === "pending").reduce((a, r) => ({
    e: a.e + (r.electronic_delta || 0), c: a.c + (r.cash_delta || 0), n: a.n + 1
  }), { e: 0, c: 0, n: 0 });
}
function renderBalances(rows) {
  if (!$("#electronic")) return;
  const b = getCachedBalance();
  const p = pendingSums(rows);
  $("#electronic").textContent = fmt((b ? b.electronic : 0) + p.e);
  $("#cash").textContent = fmt((b ? b.cash : 0) + p.c);
  const note = !b ? "Solde cloud inconnu : connecte-toi pour le récupérer."
    : p.n ? `Inclut ${p.n} transaction(s) en attente.` : "À jour.";
  document.querySelectorAll(".balance .note").forEach(el => { el.textContent = note; });
}

let syncing = false;
function setSyncMsg(text) { const el = $("#sync-message"); if (el) el.textContent = text; }
async function refreshUi() {
  if (!$("#dashboard")) return;
  const rows = await getAllLocal();
  renderRecent(rows);
  renderBalances(rows);
}
async function syncPending() {
  if (syncing) return;
  const session = (await supabase.auth.getSession()).data.session;
  if (!session) { setSyncMsg("Connecte-toi au cloud pour synchroniser."); return; }
  if (!navigator.onLine) { setSyncMsg("Hors ligne : la synchronisation reprendra avec le réseau."); return; }
  syncing = true;
  try {
    const rows = (await getAllLocal()).filter(r => r.status === "pending")
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    let ok = 0, rejected = 0, stopped = "";
    for (const t of rows) {
      const { data, error } = await supabase.rpc("add_transaction", {
        p_transaction_date: t.transaction_date,
        p_client_name: t.client_name,
        p_document_type: t.document_type,
        p_document_reference: t.document_reference,
        p_transaction_type: t.transaction_type,
        p_sender_number: t.sender_number || null,
        p_recipient_number: t.recipient_number || null,
        p_amount: t.amount,
        p_transaction_reference: t.transaction_reference,
        p_electronic_delta: t.electronic_delta,
        p_cash_delta: t.cash_delta
      });
      if (!error) { await saveLocal({ ...t, status: "synced", server_id: data, synced_at: new Date().toISOString() }); ok++; continue; }
      if (error.code === "23505") { await saveLocal({ ...t, status: "synced", note: "Déjà enregistrée" }); ok++; continue; }
      const code = error.code || "";
      const technical = !code || code === "42501" || code.startsWith("PGRST") || /^Connexion requise/.test(error.message);
      if (technical) { stopped = error.message || "Réseau indisponible"; break; }
      await saveLocal({ ...t, status: "rejected", error: error.message });
      rejected++;
    }
    await fetchBalance();
    setSyncMsg(stopped ? `Synchronisation interrompue : ${stopped}`
      : `${ok} synchronisée(s)${rejected ? `, ${rejected} refusée(s)` : ""}.`);
  } finally {
    syncing = false;
    await refreshUi();
  }
}
window.addEventListener("online", () => { syncPending(); });

async function renderCloud() {
  const box = $("#cloud-body");
  if (!box) return;
  const session = (await supabase.auth.getSession()).data.session;
  if (session) {
    box.innerHTML = `
      <p class="muted">Connecté : ${escapeHtml(session.user.email || "compte Supabase")}</p>
      <div class="row-actions"><button id="sync-now" class="primary">Synchroniser maintenant</button><button id="logout" class="ghost">Se déconnecter</button></div>
      <p id="sync-message" class="hint"></p>`;
    $("#sync-now").onclick = () => syncPending();
    $("#logout").onclick = async () => {
      const pending = pendingSums(await getAllLocal()).n;
      if (pending && !confirm(`${pending} transaction(s) ne sont pas encore synchronisées. Se déconnecter quand même ?`)) return;
      await supabase.auth.signOut();
      localStorage.removeItem("addme_balance");
      await renderCloud(); await refreshUi();
    };
    return;
  }
  box.innerHTML = `
    <p class="muted">Connecte ton compte pour synchroniser les transactions et les soldes.</p>
    <form id="cloud-form" class="form-grid">
      <label class="full">E-mail<input name="email" type="email" required placeholder="ton@email.com" autocomplete="username"></label>
      <label class="full">Mot de passe<input name="password" type="password" required autocomplete="current-password"></label>
      <button class="primary full" type="submit">Se connecter au cloud</button>
      <p id="sync-message" class="hint full"></p>
    </form>`;
  $("#cloud-form").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { error } = await supabase.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
    if (error) { setSyncMsg(error.message); return; }
    await fetchBalance();
    await renderCloud();
    await refreshUi();
    syncPending();
  });
}

async function renderDashboard() {
  resetLockTimer();
  const rows = await getAllLocal();
  app.innerHTML = `
    <div id="dashboard" class="shell">
      <header class="topbar"><div class="brand-small"><img src="/logo.svg" alt=""><div><b>ADD ME</b><small>Gérez. Transférez. Encaissez.</small></div></div><button id="lock" class="ghost">Verrouiller</button></header>
      <main>
        <section class="hero"><span>Tableau de bord</span><h2>Bonjour 👋</h2><p>Votre activité, en un seul endroit.</p></section>
        <section class="balances">
          <article class="balance"><small>Solde électronique</small><strong id="electronic">0 FCFA</strong><div class="note"></div></article>
          <article class="balance cash"><small>Solde espèces</small><strong id="cash">0 FCFA</strong><div class="note"></div></article>
        </section>
        <section class="panel">
          <h3>Nouvelle transaction</h3>
          <form id="tx-form" class="form-grid">
            <label>Date<input name="date" type="date" required></label>
            <label>Nom et prénom du client<input name="client" required placeholder="Nom du client"></label>
            <label>Type de pièce<select name="document_type"><option>CNI</option><option>Passeport</option><option>Permis de conduire</option><option>Autre</option></select></label>
            <label>Références pièce<input name="document_reference" required></label>
            <label>Type de transaction<select name="transaction_type"><option>Dépôt</option><option>Retrait</option><option>Transfert</option><option>Paiement</option></select></label>
            <label>Numéro expéditeur<input name="sender_number" inputmode="tel"></label>
            <label>Numéro destinataire<input name="recipient_number" inputmode="tel"></label>
            <label>Montant (FCFA)<input name="amount" type="number" min="1" step="1" required></label>
            <label>ID de transaction<input name="transaction_reference" required></label>
            <button class="primary full" type="submit">Enregistrer</button>
          </form>
        </section>
        <section class="panel"><div class="section-head"><h3>Transactions récentes</h3><span class="count" id="tx-count">${rows.length}</span></div><div id="recent"></div></section>
        <section class="panel cloud-panel"><h3>Connexion cloud</h3><div id="cloud-body"></div></section>
      </main>
      <footer>ADD ME · Version 1.1</footer>
    </div>`;
  $("#lock").onclick = lockScreen;
  $("#tx-form").elements.date.value = new Date().toISOString().slice(0, 10);
  renderRecent(rows);
  renderBalances(rows);
  await renderCloud();
  $("#recent").addEventListener("click", async e => {
    const id = e.target.dataset && e.target.dataset.del;
    if (!id) return;
    if (!confirm("Supprimer cette transaction refusée de cet appareil ?")) return;
    await deleteLocal(id);
    await refreshUi();
  });
  $("#tx-form").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const type = f.get("transaction_type");
    const amount = Math.round(Number(f.get("amount")));
    const rule = DELTA_RULES[type];
    if (!rule || !(amount > 0)) { alert("Type ou montant invalide."); return; }
    const electronic_delta = rule.electronic * amount;
    const cash_delta = rule.cash * amount;
    const current = await getAllLocal();
    const b = getCachedBalance();
    if (b) {
      const p = pendingSums(current);
      if (b.electronic + p.e + electronic_delta < 0 || b.cash + p.c + cash_delta < 0) {
        alert("Solde insuffisant pour cette transaction.");
        return;
      }
    }
    const date = f.get("date");
    const time = new Date().toTimeString().slice(0, 8);
    const tx = {
      localId: crypto.randomUUID(),
      date,
      transaction_date: new Date(`${date}T${time}`).toISOString(),
      client_name: f.get("client").trim(),
      document_type: f.get("document_type"),
      document_reference: f.get("document_reference").trim(),
      transaction_type: type,
      sender_number: f.get("sender_number").trim(),
      recipient_number: f.get("recipient_number").trim(),
      amount,
      transaction_reference: f.get("transaction_reference").trim(),
      electronic_delta,
      cash_delta,
      status: "pending",
      created_at: new Date().toISOString()
    };
    await saveLocal(tx);
    form.reset();
    form.elements.date.value = new Date().toISOString().slice(0, 10);
    await refreshUi();
    syncPending();
  });
  syncPending();
}
function renderRecent(rows) {
  const target = $("#recent");
  if (!target) return;
  const count = $("#tx-count"); if (count) count.textContent = rows.length;
  if (!rows.length) { target.innerHTML = '<p class="muted">Aucune transaction enregistrée.</p>'; return; }
  const badge = (t) => t.status === "synced" ? '<span class="badge ok">Synchronisée</span>'
    : t.status === "rejected" ? `<span class="badge bad">Refusée</span><button class="link-btn" data-del="${escapeHtml(t.localId)}">Supprimer</button><small>${escapeHtml(t.error || "")}</small>`
    : '<span class="badge">En attente</span>';
  target.innerHTML = rows.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8).map(t => `
    <div class="transaction"><div><b>${escapeHtml(t.client_name)}</b><small>${escapeHtml(t.transaction_type)} · ${escapeHtml(t.date)}</small>${badge(t)}</div><div class="amount">${Number(t.amount).toLocaleString("fr-FR")} F</div></div>`).join("");
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
renderPinScreen();
