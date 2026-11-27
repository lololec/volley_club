/* Volley Club : connexion à la base Supabase.
   Ce fichier remplace la base de données de Claude. Tu n'as rien à modifier ici :
   les réglages sont dans config.js. */
(function () {
  "use strict";
  var C = window.VC_CONFIG || {};
  var URL_ = String(C.SUPABASE_URL || "").replace(/\/+$/, "");
  var KEY = String(C.SUPABASE_KEY || "");
  var POLL = Math.max(2000, +C.POLL_MS || 5000);
  var OPEN = { signups: 1, teams: 1 };               /* écrits librement par les visiteurs */
  var CODE_KEY = "vc-code";

  function ss(k, v) {
    try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {}
    return null;
  }

  var configured = URL_.indexOf("https://") === 0 && URL_.indexOf("TON-PROJET") < 0 && KEY && KEY.indexOf("COLLE") < 0;
  if (!configured) {
    window.VC_CONFIG_ERROR = "ouvre le fichier config.js et colle l’adresse et la clé de ton projet Supabase.";
    window.claude = { use: function () { return Promise.resolve(null); } };
    return;
  }

  /* Un code admin mémorisé n'a de sens que pendant la session en cours */
  if (ss("vc-adm") === "1" && !ss(CODE_KEY)) ss("vc-adm", null);

  /* ---------- Requêtes ---------- */
  function req(method, path, body, headers) {
    var h = { apikey: KEY };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (headers) for (var k in headers) h[k] = headers[k];
    return fetch(URL_ + "/rest/v1/" + path, {
      method: method, headers: h, cache: "no-store",
      body: body === undefined ? undefined : JSON.stringify(body)
    }).then(function (r) {
      if (r.ok) return r.status === 204 ? null : r.text().then(function (t) { return t ? JSON.parse(t) : null; });
      return r.text().then(function (t) {
        var e = new Error(t || r.statusText);
        e.code = (r.status === 400 || r.status === 401 || r.status === 403) ? "invalid_argument" : "unavailable";
        throw e;
      });
    });
  }
  var OPS = { "==": "eq", ">=": "gte", ">": "gt", "<=": "lte", "<": "lt" };
  function listPath(col, filters) {
    var p = "docs?col=eq." + encodeURIComponent(col) + "&select=id,data&limit=1000";
    (filters || []).forEach(function (f) { p += "&data->>" + f.field + "=" + f.op + "." + encodeURIComponent(f.value); });
    return p;
  }

  /* ---------- Écritures (avec rafraîchissement juste après) ---------- */
  var epoch = 0, inflight = 0;
  function write(fn) {
    epoch++; inflight++;
    var p;
    try { p = Promise.resolve(fn()); } catch (e) { p = Promise.reject(e); }
    function done() { inflight--; subs.forEach(function (s) { s.js = null; }); pollAll(); }
    p.then(done, done);
    return p;
  }
  function adminWrite(op, col, id, data) {
    var code = ss(CODE_KEY);
    if (!code) return Promise.reject({ code: "invalid_argument", message: "Espace admin verrouillé" });
    return req("POST", "rpc/admin_write", { p_code: code, p_op: op, p_col: col, p_id: id, p_data: data || {} });
  }

  /* ---------- Abonnements (lecture régulière) ---------- */
  var subs = [];
  function docSnap(rows) {
    var r = rows && rows[0];
    return { id: r ? r.id : "", exists: !!r, data: function () { return r ? r.data : undefined; }, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function colSnap(rows) {
    var docs = (rows || []).map(function (r) { return { id: r.id, exists: true, data: function () { return r.data; } }; });
    return { docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false } };
  }
  function pollSub(s) {
    var ep = epoch;
    return req("GET", s.path).then(function (rows) {
      if (ep !== epoch || inflight > 0) return;      /* une écriture a eu lieu entre-temps : on attend le prochain tour */
      var js = JSON.stringify(rows);
      if (s.js === js) return;
      s.js = js; s.ok = true;
      s.cb(s.make(rows));
    }, function (e) {
      if (!s.ok && !s.failed) { s.failed = true; if (s.err) s.err({ code: "unavailable", message: String(e && e.message) }); }
    });
  }
  function pollAll() { subs.forEach(pollSub); }
  function subscribe(path, make, cb, err) {
    var s = { path: path, make: make, cb: cb, err: err, js: null };
    subs.push(s); pollSub(s);
    return function () { var i = subs.indexOf(s); if (i > -1) subs.splice(i, 1); };
  }
  setInterval(function () { if (!document.hidden) pollAll(); }, POLL);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) pollAll(); });

  /* ---------- Interface identique à celle de la base de Claude ---------- */
  function split(path) { var i = path.indexOf("/"); return [path.slice(0, i), path.slice(i + 1)]; }
  function docRef(path) {
    var a = split(path), col = a[0], id = a[1];
    var one = "docs?col=eq." + encodeURIComponent(col) + "&id=eq." + encodeURIComponent(id) + "&select=id,data";
    return {
      id: id, path: path,
      get: function () { return req("GET", one).then(docSnap); },
      set: function (data) {
        return write(function () {
          return OPEN[col]
            ? req("POST", "docs?on_conflict=col,id", [{ col: col, id: id, data: data }], { Prefer: "resolution=merge-duplicates,return=minimal" })
            : adminWrite("set", col, id, data);
        });
      },
      update: function (data) {
        return write(function () {
          if (!OPEN[col]) return adminWrite("update", col, id, data);
          return req("GET", one).then(function (rows) {
            var cur = (rows && rows[0] && rows[0].data) || {};
            return req("POST", "docs?on_conflict=col,id", [{ col: col, id: id, data: Object.assign({}, cur, data) }], { Prefer: "resolution=merge-duplicates,return=minimal" });
          });
        });
      },
      delete: function () {
        return write(function () {
          return OPEN[col]
            ? req("DELETE", "docs?col=eq." + encodeURIComponent(col) + "&id=eq." + encodeURIComponent(id), undefined, { Prefer: "return=minimal" })
            : adminWrite("delete", col, id);
        });
      },
      onSnapshot: function (cb, err) {
        if (path === "config/admin") {                 /* le code existe toujours : il est créé dans setup.sql */
          setTimeout(function () { cb({ id: "admin", exists: true, data: function () { return {}; } }); }, 0);
          return function () {};
        }
        return subscribe(one, docSnap, cb, err);
      }
    };
  }
  function query(col, filters) {
    return {
      where: function (field, op, value) { return query(col, filters.concat([{ field: field, op: OPS[op] || "eq", value: value }])); },
      get: function () { return req("GET", listPath(col, filters)).then(colSnap); },
      onSnapshot: function (cb, err) { return subscribe(listPath(col, filters), colSnap, cb, err); }
    };
  }
  var DB = {
    doc: docRef,
    collection: function (col) { var q = query(col, []); q.doc = function (id) { return docRef(col + "/" + id); }; return q; }
  };
  var USER = {
    canEdit: function () { return Promise.resolve(true); },   /* le code admin protège les écritures */
    isOwner: function () { return Promise.resolve(false); },
    can: function () { return Promise.resolve(null); },
    id: function () { return Promise.resolve(null); }
  };

  window.claude = { use: function (name) { return Promise.resolve(name === "db" ? DB : name === "user" ? USER : null); } };

  /* ---------- Connexion admin ---------- */
  window.VC_ADMIN = {
    login: function (code) {
      return req("POST", "rpc/admin_check", { p_code: code }).then(function (ok) {
        if (ok === true) { ss(CODE_KEY, code); return { ok: true }; }
        return { ok: false, msg: "Code incorrect" };
      }, function () { return { ok: false, msg: "Connexion impossible : vérifie ton réseau et config.js" }; });
    },
    logout: function () { ss(CODE_KEY, null); }
  };
})();
