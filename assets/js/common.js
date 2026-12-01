/* Közös segédfüggvények: tárolás, dátumkezelés, szabad időpontok számítása. */
(function (root) {
  var K = { content: "hw_content_v1", bookings: "hw_bookings_v1", pin: "hw_pin_v1", consent: "hw_consent_v1", userSession: "hw_user_session_v1" };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function read(k, def) {
    try { var v = root.localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function write(k, v) {
    try { root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function merge(def, o) {
    if (Array.isArray(def) || typeof def !== "object" || def === null) return o === undefined ? def : o;
    var r = {}, k;
    for (k in def) r[k] = merge(def[k], o ? o[k] : undefined);
    if (o) for (k in o) if (!(k in r)) r[k] = o[k];
    return r;
  }

  var Store = {
    getContent: function () {
      var c = merge(clone(root.DEFAULT_CONTENT), read(K.content, {}));
      /* Régi mentésben még a "Hollywood fodrász" helykitöltő szerepelt: cseréljük a valódi fodrászokra. */
      if (c.staff.length === 1 && c.staff[0].name === "Hollywood fodrász") c.staff = clone(root.DEFAULT_CONTENT.staff);
      return c;
    },
    saveContent: function (c) { return write(K.content, c); },
    resetContent: function () { try { root.localStorage.removeItem(K.content); } catch (e) {} },
    getBookings: function () { return read(K.bookings, []); },
    saveBookings: function (b) { return write(K.bookings, b); },
    getPin: function () { return read(K.pin, null); },
    savePin: function (p) { return write(K.pin, p); },
    getConsent: function () { return read(K.consent, null); },
    saveConsent: function (c) { return write(K.consent, c); },
    /* Vendég belépés (bemutató): csak azt jegyzi meg, ki van belépve (név, email, telefon). */
    getUser: function () { return read(K.userSession, null); },
    saveUser: function (u) { return write(K.userSession, u); },
    clearUser: function () { try { root.localStorage.removeItem(K.userSession); } catch (e) {} }
  };

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toMin(t) { var p = String(t).split(":"); return Number(p[0]) * 60 + Number(p[1] || 0); }
  function fromMin(m) { return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseKey(k) { var p = k.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function initials(n) {
    var p = String(n || "?").trim().split(/\s+/);
    return (p[0].charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
  }
  /* Email és telefonszám egységesítése, hogy a foglalások a belépett vendéghez párosíthatók legyenek. */
  function normEmail(e) { return String(e || "").trim().toLowerCase(); }
  function normPhone(p) {
    var d = String(p || "").replace(/\D/g, "");
    if (d.indexOf("06") === 0) d = "36" + d.slice(2);
    return d;
  }
  function isUsersBooking(u, b) {
    if (!u || !b) return false;
    if ((u.bookingIds || []).indexOf(b.id) !== -1) return true;
    return (u.email && normEmail(u.email) === normEmail(b.email)) || (u.phone && normPhone(u.phone).length >= 8 && normPhone(u.phone) === normPhone(b.phone));
  }
  function uid(p) { return (p || "id") + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }

  var DAYS = ["vasárnap", "hétfő", "kedd", "szerda", "csütörtök", "péntek", "szombat"];
  var DAYS_SHORT = ["Vas", "Hét", "Ked", "Sze", "Csü", "Pén", "Szo"];
  var MONTHS = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."];

  function formatPrice(p) {
    if (p === "" || p == null || isNaN(Number(p))) return "Ár egyeztetés szerint";
    return Number(p).toLocaleString("hu-HU") + " Ft";
  }

  /* Nyitvatartás adott napra: {open, close} percben, vagy null ha zárva. */
  function hoursFor(c, date) {
    var h = null, i;
    for (i = 0; i < c.hours.length; i++) if (c.hours[i].dow === date.getDay()) h = c.hours[i];
    if (!h || !h.open || !h.close) return null;
    if ((c.closedDates || []).indexOf(dateKey(date)) !== -1) return null;
    return { open: toMin(h.open), close: toMin(h.close) };
  }

  function overlaps(b, dk, staffId, t, dur) {
    return b.status !== "lemondva" && b.staffId === staffId && b.date === dk &&
      t < toMin(b.start) + b.duration && t + dur > toMin(b.start);
  }

  /* Szabad kezdési időpontok egy napra. staffId: "any" vagy konkrét fodrász. */
  function freeSlots(c, bookings, date, duration, staffId, now) {
    var hh = hoursFor(c, date);
    if (!hh || !duration) return [];
    var step = Number(c.settings.slotStep) || 30;
    var minTime = (now || new Date()).getTime() + Number(c.settings.minAdvanceHours || 0) * 3600000;
    var dk = dateKey(date);
    var staff = c.staff.filter(function (s) {
      return s.active !== false && (!staffId || staffId === "any" || s.id === staffId);
    });
    var out = [], t;
    for (t = hh.open; t + duration <= hh.close; t += step) {
      var start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(t / 60), t % 60);
      if (start.getTime() < minTime) continue;
      var free = null, i;
      for (i = 0; i < staff.length && !free; i++) {
        var s = staff[i];
        if ((s.timeOff || []).indexOf(dk) !== -1) continue;
        var busy = false, j;
        for (j = 0; j < bookings.length; j++) if (overlaps(bookings[j], dk, s.id, t, duration)) { busy = true; break; }
        if (!busy) free = s;
      }
      if (free) out.push({ time: fromMin(t), staffId: free.id });
    }
    return out;
  }

  /* Nyitva most? Szöveg a hero-ba. */
  function openStatus(c, now) {
    now = now || new Date();
    var hh = hoursFor(c, now), m = now.getHours() * 60 + now.getMinutes();
    if (hh && m >= hh.open && m < hh.close) return { open: true, text: "Most nyitva, ma " + fromMin(hh.open) + "–" + fromMin(hh.close) };
    if (hh && m < hh.open) return { open: false, text: "Ma " + fromMin(hh.open) + "-kor nyitunk" };
    for (var i = 1; i <= 7; i++) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), h2 = hoursFor(c, d);
      if (h2) return { open: false, text: "Zárva, legközelebb " + (i === 1 ? "holnap" : DAYS[d.getDay()]) + " " + fromMin(h2.open) + "-kor nyitunk" };
    }
    return { open: false, text: "Zárva" };
  }

  function hashPin(p) {
    var h = 5381, s = "hw|" + p, i;
    for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return String(h);
  }

  var API = {
    Store: Store, pad: pad, toMin: toMin, fromMin: fromMin, dateKey: dateKey, parseKey: parseKey, esc: esc, uid: uid, initials: initials, normEmail: normEmail, normPhone: normPhone, isUsersBooking: isUsersBooking,
    DAYS: DAYS, DAYS_SHORT: DAYS_SHORT, MONTHS: MONTHS, formatPrice: formatPrice, hoursFor: hoursFor,
    freeSlots: freeSlots, openStatus: openStatus, hashPin: hashPin, clone: clone, merge: merge
  };
  root.HW = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;

  /* Vendég belépés (bemutató): közös űrlap a foglaláshoz és a profil oldalhoz. */
  API.Auth = {
    formHtml: function (v, title, intro) {
      var f = v.form || {};
      return '<h3>' + esc(title) + '</h3><p class="svc-meta">' + esc(intro) + '</p>' +
        (v.error ? '<p class="err" role="alert">' + esc(v.error) + "</p>" : "") +
        '<form id="loginForm" novalidate>' +
        '<label class="f">Név<input class="in" name="name" autocomplete="name" value="' + esc(f.name || "") + '"></label>' +
        '<label class="f">Email<input class="in" name="email" type="email" inputmode="email" autocomplete="email" value="' + esc(f.email || "") + '"></label>' +
        '<label class="f">Telefonszám<input class="in" name="phone" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(f.phone || "") + '"></label>' +
        '<label class="f">Jelszó<input class="in" name="pw" type="password" autocomplete="current-password"></label>' +
        '<button type="submit" class="btn btn-red" style="width:100%">Belépés</button></form>' +
        '<div class="notice" style="margin-top:16px"><b>Bemutató belépés:</b> a jelszót most még nem ellenőrzi a rendszer, és regisztrálni sem kell. A valódi, jelszavas belépés később érkezik.</div>';
    },
    /* Visszaad: { user } siker esetén, vagy { error, form } hiba esetén. */
    submit: function (form) {
      var f = { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim() };
      var err = API.Auth.validate(f);
      if (!err && !form.pw.value) err = "Írd be a jelszavad.";
      if (err) return { error: err, form: f };
      var old = Store.getUser() || {};
      var u = { name: f.name, email: f.email, phone: f.phone, bookingIds: old.bookingIds || [], at: new Date().toISOString() };
      if (!Store.saveUser(u)) return { error: "A belépés nem sikerült: a böngésző nem engedi az adatok mentését (privát mód?).", form: f };
      return { user: u };
    },
    validate: function (f) {
      if (f.name.length < 2) return "Add meg a neved.";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return "Adj meg egy érvényes email címet.";
      if (!/^[+0-9 ()\/-]{7,}$/.test(f.phone)) return "Adj meg egy érvényes telefonszámot.";
      return "";
    }
  };

  /* Téma: CSS változók a tartalomból. */
  API.applyTheme = function (c) {
    var r = root.document && root.document.documentElement;
    if (!r) return;
    r.style.setProperty("--blue", c.theme.blue);
    r.style.setProperty("--blue2", c.theme.blueLight);
    r.style.setProperty("--red", c.theme.red);
  };
})(typeof window !== "undefined" ? window : globalThis);
