/* Vendég belépés és profil (bemutató).
   A belépés most csak jelképes: nincs valódi jelszóellenőrzés, a böngésző csak megjegyzi a vendég adatait.
   A profil azokat a foglalásokat mutatja, amelyeknél az email vagy a telefonszám egyezik.
   A valódi, szerveres belépés a közös adatbázissal együtt jön. */
(function () {
  var H = window.HW, esc = H.esc, C = H.Store.getContent();
  H.applyTheme(C);
  var $ = function (s) { return document.querySelector(s); };
  var b = C.business;
  $("#brandLogo").innerHTML = b.logo ? '<img src="' + esc(b.logo) + '" alt="' + esc(b.name) + ' logó">' : "";
  $("#brandText").innerHTML = esc(b.shortName) + "<small>Fodrászat</small>";

  var V = { error: "", tab: "upcoming", form: {}, saved: false };
  function staffById(id) { return C.staff.filter(function (s) { return s.id === id; })[0]; }
  function svcNames(ids) {
    return (ids || []).map(function (id) { var s = C.services.filter(function (x) { return x.id === id; })[0]; return s ? s.name : "Törölt szolgáltatás"; }).join(" + ");
  }
  function dayLabel(k) {
    var d = H.parseKey(k), t = new Date(), today = H.dateKey(t), tom = H.dateKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1));
    var base = d.getFullYear() + ". " + H.MONTHS[d.getMonth()] + " " + d.getDate() + ". (" + H.DAYS[d.getDay()] + ")";
    return k === today ? "Ma, " + base : k === tom ? "Holnap, " + base : base;
  }
  var STATUS = { visszaigazolt: "Visszaigazolt", lemondva: "Lemondva", megjelent: "Megjelentél", "nem jelent meg": "Nem jelentél meg" };

  /* ---------- belépés ---------- */
  function loginHtml() {
    return '<div class="pro-card">' + H.Auth.formHtml(V, "Belépés", "Lépj be, hogy foglalhass, és lásd az időpontjaidat.") + "</div>";
  }

  /* ---------- profil ---------- */
  function profileHtml(u) {
    var all = H.Store.getBookings().filter(function (x) { return H.isUsersBooking(u, x); });
    var now = new Date(), todayK = H.dateKey(now), nowMin = now.getHours() * 60 + now.getMinutes();
    function isPast(x) { return x.date < todayK || (x.date === todayK && H.toMin(x.start) + x.duration <= nowMin); }
    var up = all.filter(function (x) { return !isPast(x); }).sort(function (a, c) { return (a.date + a.start).localeCompare(c.date + c.start); });
    var past = all.filter(isPast).sort(function (a, c) { return (c.date + c.start).localeCompare(a.date + a.start); });
    var list = V.tab === "upcoming" ? up : past;
    var name = u.name || (all[0] && all[0].name) || "";

    var html = '<div class="pro-head"><div class="avatar">' + esc(H.initials(name || u.email)) + '</div><div><p class="svc-meta">Szia,</p><h2>' + esc(name || "vendégünk") + "</h2>" +
      '<p class="svc-meta">' + esc([u.email, u.phone].filter(Boolean).join(" · ")) + "</p></div></div>" +
      '<p style="margin:18px 0"><a class="btn btn-red" style="width:100%" href="index.html#foglalas">Új időpont foglalása</a></p>' +
      '<div class="tabs" role="tablist"><button role="tab" class="tab ' + (V.tab === "upcoming" ? "on" : "") + '" data-tab="upcoming" aria-selected="' + (V.tab === "upcoming") + '">Közelgő (' + up.length + ")</button>" +
      '<button role="tab" class="tab ' + (V.tab === "past" ? "on" : "") + '" data-tab="past" aria-selected="' + (V.tab === "past") + '">Korábbi (' + past.length + ")</button>" +
      '<button role="tab" class="tab ' + (V.tab === "data" ? "on" : "") + '" data-tab="data" aria-selected="' + (V.tab === "data") + '">Adataim</button></div>';

    if (V.tab === "data") {
      html += (V.error ? '<p class="err" role="alert">' + esc(V.error) + "</p>" : "") + (V.saved ? '<p class="ok-msg" role="status">Elmentve.</p>' : "") +
        '<form id="dataForm" novalidate>' +
        '<label class="f">Név<input class="in" name="name" autocomplete="name" value="' + esc(u.name || "") + '"></label>' +
        '<label class="f">Email<input class="in" name="email" type="email" inputmode="email" autocomplete="email" value="' + esc(u.email || "") + '"></label>' +
        '<label class="f">Telefonszám<input class="in" name="phone" type="tel" inputmode="tel" autocomplete="tel" value="' + esc(u.phone || "") + '"></label>' +
        '<div class="data-actions"><button type="submit" class="btn btn-blue">Adatok mentése</button><button type="button" class="btn btn-line dark" data-logout>Kijelentkezés</button></div></form>';
    } else if (!list.length) {
      html += '<div class="empty">' + (V.tab === "upcoming" ? "Nincs közelgő időpontod. Foglalj egyet, és itt fogod látni." : "Még nincs korábbi időpontod.") + "</div>";
    } else {
      list.forEach(function (x) {
        var end = H.fromMin(H.toMin(x.start) + x.duration), stf = staffById(x.staffId);
        html += '<div class="appt' + (x.status === "lemondva" ? " off" : "") + '"><div class="appt-time"><b>' + esc(x.start) + "</b><span>" + esc(end) + "</span></div>" +
          '<div class="appt-body"><b>' + esc(dayLabel(x.date)) + "</b><span>" + esc(svcNames(x.serviceIds)) + " · " + esc(x.duration) + " perc</span>" +
          (stf ? "<span>Fodrász: " + esc(stf.name) + "</span>" : "") +
          (x.code ? "<span>Foglalási kód: <b>" + esc(x.code) + "</b></span>" : "") + "</div>" +
          '<span class="badge st-' + esc((x.status || "").replace(/\s+/g, "-")) + '">' + esc(STATUS[x.status] || x.status || "") + "</span></div>";
      });
      if (V.tab === "upcoming") html += '<p class="svc-meta">Lemondáshoz vagy módosításhoz hívj: <a href="tel:' + esc(b.phone) + '">' + esc(b.phoneDisplay) + "</a>.</p>";
    }
    html += C.settings.demoMode ? '<div class="notice" style="margin-top:18px"><b>Bemutató üzemmód:</b> most csak az ezen az eszközön leadott foglalásaid látszanak. A közös adatbázissal bármelyik eszközről látni fogod őket.</div>' : "";
    return '<div class="pro-card">' + html + "</div>";
  }

  function render() {
    var u = H.Store.getUser();
    $("#headAction").innerHTML = u ? '<button class="btn btn-line btn-sm" data-logout>Kijelentkezés</button>' : '<a class="btn btn-red btn-sm" href="index.html#foglalas">Időpontfoglalás</a>';
    $("#proRoot").innerHTML = '<p><a class="back" href="index.html">&larr; Vissza a főoldalra</a></p>' + (u ? profileHtml(u) : loginHtml());
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) return;
    if (t.hasAttribute("data-tab")) { V.tab = t.getAttribute("data-tab"); V.error = ""; V.saved = false; render(); return; }
    if (t.hasAttribute("data-logout")) { H.Store.clearUser(); V.tab = "upcoming"; render(); window.scrollTo(0, 0); }
  });
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (f.id === "loginForm") {
      e.preventDefault();
      var r = H.Auth.submit(f);
      if (r.error) { V.error = r.error; V.form = r.form; return render(); }
      V.error = ""; V.form = {};
      /* Ha a foglalásból jött, menjen vissza oda. */
      if (/[?&]vissza=foglalas/.test(location.search)) { location.href = "index.html#foglalas"; return; }
      render(); window.scrollTo(0, 0);
    }
    if (f.id === "dataForm") {
      e.preventDefault();
      var u = H.Store.getUser(), d = { name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim() };
      var err = H.Auth.validate(d);
      if (err) { V.error = err; V.saved = false; return render(); }
      u.name = d.name; u.email = d.email; u.phone = d.phone;
      if (!H.Store.saveUser(u)) { V.error = "Nem sikerült menteni."; V.saved = false; return render(); }
      V.error = ""; V.saved = true; render();
    }
  });
  /* Ha egy másik fülön új foglalás készül, frissüljön a lista. */
  window.addEventListener("storage", render);
  render();
})();
