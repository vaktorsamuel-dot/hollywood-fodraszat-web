/* Fodrász belépés és profil (bemutató).
   A belépés most csak jelképes: nincs valódi jelszóellenőrzés, a böngésző csak megjegyzi, ki lépett be.
   A valódi, szerveres belépés a 3. fázisban jön (lásd CLAUDE.md). */
(function () {
  var H = window.HW, esc = H.esc, C = H.Store.getContent();
  H.applyTheme(C);
  var $ = function (s) { return document.querySelector(s); };
  var b = C.business;
  $("#brandLogo").innerHTML = b.logo ? '<img src="' + esc(b.logo) + '" alt="' + esc(b.name) + ' logó">' : "";
  $("#brandText").innerHTML = esc(b.shortName) + "<small>Fodrászat</small>";

  var V = { pick: null, error: "", tab: "upcoming" };
  function staffList() { return C.staff.filter(function (s) { return s.active !== false; }); }
  function staffById(id) { return C.staff.filter(function (s) { return s.id === id; })[0]; }
  function svcNames(ids) {
    return (ids || []).map(function (id) { var s = C.services.filter(function (x) { return x.id === id; })[0]; return s ? s.name : "Törölt szolgáltatás"; }).join(" + ");
  }
  function avatar(s, cls) {
    return '<div class="avatar ' + (cls || "") + '">' + (s.photo ? '<img src="' + esc(s.photo) + '" alt="' + esc(s.name) + '">' : esc(H.initials(s.name))) + "</div>";
  }
  function dayLabel(k) {
    var d = H.parseKey(k), t = new Date(), today = H.dateKey(t), tom = H.dateKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1));
    var base = d.getFullYear() + ". " + H.MONTHS[d.getMonth()] + " " + d.getDate() + ". (" + H.DAYS[d.getDay()] + ")";
    return k === today ? "Ma, " + base : k === tom ? "Holnap, " + base : base;
  }
  var STATUS = { visszaigazolt: "Visszaigazolt", lemondva: "Lemondva", megjelent: "Megjelent", "nem jelent meg": "Nem jelent meg" };

  /* ---------- belépés ---------- */
  function loginHtml() {
    var list = staffList();
    if (!list.length) return '<div class="pro-card"><h2>Fodrász belépés</h2><div class="empty">Még nincs fodrász felvéve. Az adminban tudod hozzáadni.</div></div>';
    return '<div class="pro-card"><h2>Fodrász belépés</h2><p class="svc-meta">Válaszd ki magad, és lépj be, hogy lásd a saját időpontjaidat.</p>' +
      (V.error ? '<p class="err" role="alert">' + esc(V.error) + "</p>" : "") +
      '<form id="loginForm" novalidate><div class="pick-list">' + list.map(function (s) {
        var sel = V.pick === s.id;
        return '<button type="button" class="opt radio ' + (sel ? "sel" : "") + '" data-pick="' + esc(s.id) + '" aria-pressed="' + sel + '">' +
          '<span class="tick">' + (sel ? "●" : "") + "</span>" + avatar(s, "sm") + "<span><b>" + esc(s.name) + "</b></span></button>";
      }).join("") + "</div>" +
      '<label class="f">Jelszó<input class="in" name="pw" type="password" autocomplete="current-password"></label>' +
      '<button type="submit" class="btn btn-red" style="width:100%">Belépés</button></form>' +
      '<div class="notice" style="margin-top:16px"><b>Bemutató belépés:</b> a jelszót most még nem ellenőrzi a rendszer, bármit beírhatsz. A valódi, jelszavas belépés a közös adatbázissal együtt érkezik.</div></div>';
  }

  /* ---------- profil ---------- */
  function profileHtml(s) {
    var all = H.Store.getBookings().filter(function (x) { return x.staffId === s.id; });
    var now = new Date(), todayK = H.dateKey(now), nowMin = now.getHours() * 60 + now.getMinutes();
    function isPast(x) { return x.date < todayK || (x.date === todayK && H.toMin(x.start) + x.duration <= nowMin); }
    var up = all.filter(function (x) { return !isPast(x); }).sort(function (a, c) { return (a.date + a.start).localeCompare(c.date + c.start); });
    var past = all.filter(isPast).sort(function (a, c) { return (c.date + c.start).localeCompare(a.date + a.start); });
    var todayCount = up.filter(function (x) { return x.date === todayK && x.status !== "lemondva"; }).length;
    var list = V.tab === "upcoming" ? up : past;

    var html = '<div class="pro-head">' + avatar(s) + '<div><p class="svc-meta">Szia,</p><h2>' + esc(s.name) + "</h2></div></div>" +
      '<div class="pro-stats"><div><b>' + todayCount + "</b><span>mai időpont</span></div><div><b>" +
      up.filter(function (x) { return x.status !== "lemondva"; }).length + "</b><span>közelgő</span></div></div>" +
      '<div class="tabs" role="tablist"><button role="tab" class="tab ' + (V.tab === "upcoming" ? "on" : "") + '" data-tab="upcoming" aria-selected="' + (V.tab === "upcoming") + '">Közelgő</button>' +
      '<button role="tab" class="tab ' + (V.tab === "past" ? "on" : "") + '" data-tab="past" aria-selected="' + (V.tab === "past") + '">Korábbi</button></div>';

    if (!list.length) {
      html += '<div class="empty">' + (V.tab === "upcoming" ? "Nincs közelgő időpontod. Ha valaki hozzád foglal, itt fog megjelenni." : "Még nincs korábbi időpontod.") + "</div>";
    } else {
      var lastDay = null;
      list.forEach(function (x) {
        if (x.date !== lastDay) { html += '<h3 class="day-h">' + esc(dayLabel(x.date)) + "</h3>"; lastDay = x.date; }
        var end = H.fromMin(H.toMin(x.start) + x.duration);
        html += '<div class="appt' + (x.status === "lemondva" ? " off" : "") + '"><div class="appt-time"><b>' + esc(x.start) + "</b><span>" + esc(end) + "</span></div>" +
          '<div class="appt-body"><b>' + esc(x.name) + '</b><span>' + esc(svcNames(x.serviceIds)) + " · " + esc(x.duration) + " perc</span>" +
          (x.phone ? '<a href="tel:' + esc(x.phone.replace(/[^+0-9]/g, "")) + '">' + esc(x.phone) + "</a>" : "") +
          (x.note ? '<span class="appt-note">„' + esc(x.note) + '”</span>' : "") + "</div>" +
          '<span class="badge st-' + esc((x.status || "").replace(/\s+/g, "-")) + '">' + esc(STATUS[x.status] || x.status || "") + "</span></div>";
      });
    }
    html += C.settings.demoMode ? '<div class="notice" style="margin-top:18px"><b>Bemutató üzemmód:</b> itt csak az ezen az eszközön leadott foglalások látszanak. A közös adatbázissal minden foglalás megjelenik, bármelyik telefonról jött.</div>' : "";
    return '<div class="pro-card">' + html + "</div>";
  }

  function render() {
    var sess = H.Store.getStaffSession(), s = sess && staffById(sess.staffId);
    if (sess && !s) { H.Store.clearStaffSession(); sess = null; }
    $("#headAction").innerHTML = s ? '<button class="btn btn-line btn-sm" data-logout>Kijelentkezés</button>' : '<a class="btn btn-red btn-sm" href="index.html#foglalas">Időpontfoglalás</a>';
    $("#proRoot").innerHTML = '<p><a class="back" href="index.html">&larr; Vissza a főoldalra</a></p>' + (s ? profileHtml(s) : loginHtml());
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) return;
    if (t.hasAttribute("data-pick")) { V.pick = t.getAttribute("data-pick"); V.error = ""; var pw = document.querySelector("[name=pw]"), v = pw ? pw.value : ""; render(); var p2 = document.querySelector("[name=pw]"); if (p2) { p2.value = v; p2.focus(); } return; }
    if (t.hasAttribute("data-tab")) { V.tab = t.getAttribute("data-tab"); render(); return; }
    if (t.hasAttribute("data-logout")) { H.Store.clearStaffSession(); V.pick = null; V.tab = "upcoming"; render(); window.scrollTo(0, 0); }
  });
  document.addEventListener("submit", function (e) {
    if (e.target.id !== "loginForm") return;
    e.preventDefault();
    if (!V.pick) { V.error = "Válaszd ki, melyik fodrász vagy."; return render(); }
    if (!e.target.pw.value) { V.error = "Írd be a jelszavad."; return render(); }
    if (!H.Store.saveStaffSession({ staffId: V.pick, at: new Date().toISOString() })) { V.error = "A belépés nem sikerült: a böngésző nem engedi az adatok mentését (privát mód?)."; return render(); }
    V.error = ""; render(); window.scrollTo(0, 0);
  });
  /* Ha a főoldalon közben új foglalás jön (másik fülön), frissüljön a lista. */
  window.addEventListener("storage", render);
  render();
})();
