// @ts-nocheck
// Managed by MahirGPT (read-only): client for the website's local database.
// Usage: import { createMahirData } from "@/lib/mahirgpt-data"; const db = createMahirData("<site id>");
function createMahirData(siteId, options) {
  var base = (options && options.base) || "https://mahirgpt.com/api/sites";
  var key = "mahirdata:" + siteId;
  var mem = {};
  var listeners = [];
  function read(k) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return mem[k] || null; }
  }
  function write(k, v) {
    mem[k] = v;
    try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) {}
  }
  function session() { return read(key); }
  function setSession(v) {
    write(key, v);
    var u = v && v.user ? v.user : null;
    listeners.slice().forEach(function (f) { try { f(u); } catch (e) {} });
  }
  async function call(path, method, body, params) {
    var url = base + path + "?site=" + encodeURIComponent(siteId);
    if (params) {
      Object.keys(params).forEach(function (k) {
        var v = params[k];
        if (v === undefined || v === null || v === "") return;
        url += "&" + k + "=" + encodeURIComponent(typeof v === "object" ? JSON.stringify(v) : String(v));
      });
    }
    var headers = { Accept: "application/json" };
    var s = session();
    if (s && s.token) headers.Authorization = "Bearer " + s.token;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    var res = await fetch(url, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) });
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (res.status === 401 && s && s.token && path === "/data") setSession(null);
    if (!res.ok || !data || data.ok === false) {
      var err = new Error((data && data.message) || "Request failed (" + res.status + ")");
      err.status = res.status;
      err.code = data && data.error;
      err.data = data && data.data;
      throw err;
    }
    return data;
  }
  async function upload(folder, file, opts) {
    var url = base + "/files?site=" + encodeURIComponent(siteId) + "&folder=" + encodeURIComponent(folder);
    var form = new FormData();
    form.append("file", file, (opts && opts.name) || file.name || "file");
    var headers = { Accept: "application/json" };
    var s = session();
    if (s && s.token) headers.Authorization = "Bearer " + s.token;
    var res = await fetch(url, { method: "POST", headers: headers, body: form });
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || !data || data.ok === false) {
      var err = new Error((data && data.message) || "Upload failed (" + res.status + ")");
      err.status = res.status;
      err.code = data && data.error;
      throw err;
    }
    return data.file;
  }
  async function ai(name, messages, opts) {
    opts = opts || {};
    var url = base + "/ai?site=" + encodeURIComponent(siteId) + "&name=" + encodeURIComponent(name);
    var headers = { Accept: "application/x-ndjson", "Content-Type": "application/json" };
    var s = session();
    if (s && s.token) headers.Authorization = "Bearer " + s.token;
    var res = await fetch(url, { method: "POST", headers: headers, body: JSON.stringify({ messages: messages }), signal: opts.signal });
    if (!res.ok || !res.body) {
      var data = null;
      try { data = await res.json(); } catch (e) {}
      var err = new Error((data && data.message) || "The assistant is not available (" + res.status + ")");
      err.status = res.status;
      err.code = data && data.error;
      throw err;
    }
    var reader = res.body.getReader();
    var decoder = new TextDecoder();
    var buf = "";
    var text = "";
    for (;;) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      var lines = buf.split("\n");
      buf = lines.pop();
      for (var i = 0; i < lines.length; i++) {
        if (!lines[i]) continue;
        var ev = null;
        try { ev = JSON.parse(lines[i]); } catch (e) { continue; }
        if (ev.t === "text") {
          text += ev.d;
          if (opts.onText) { try { opts.onText(ev.d, text); } catch (e) {} }
        } else if (ev.t === "error") {
          var e2 = new Error(ev.message || "The assistant stopped.");
          e2.code = ev.code;
          throw e2;
        }
      }
    }
    return text;
  }
  function dataUrlToBlob(u) {
    var i = u.indexOf(",");
    var type = u.slice(5, i).split(";")[0] || "image/png";
    var bin = atob(u.slice(i + 1));
    var arr = new Uint8Array(bin.length);
    for (var j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
    return new Blob([arr], { type: type });
  }
  // Shrinks an image on the device for a "vision" assistant: longest side <= 1568 px, JPEG.
  // scale = original width / sent width: multiply coordinates the AI gives by it.
  async function image(src, opts) {
    opts = opts || {};
    var max = Math.min(opts.maxSide || 1568, 1568);
    var blob;
    if (typeof src === "string") blob = src.indexOf("data:") === 0 ? dataUrlToBlob(src) : await (await fetch(src)).blob();
    else if (typeof Blob !== "undefined" && src instanceof Blob) blob = src;
    else if (src && (src instanceof Uint8Array || src instanceof ArrayBuffer)) blob = new Blob([src], { type: opts.type || "image/png" });
    else throw new Error("db.ai.image needs a Blob, a Uint8Array or a data URL.");
    var bmp = await createImageBitmap(blob);
    var w = bmp.width, h = bmp.height;
    var k = Math.min(1, max / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    var canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(cw, ch) : Object.assign(document.createElement("canvas"), { width: cw, height: ch });
    canvas.getContext("2d").drawImage(bmp, 0, 0, cw, ch);
    if (bmp.close) bmp.close();
    var out = null;
    var qualities = [0.8, 0.6, 0.45];
    for (var q = 0; q < qualities.length; q++) {
      out = canvas.convertToBlob
        ? await canvas.convertToBlob({ type: "image/jpeg", quality: qualities[q] })
        : await new Promise(function (r) { canvas.toBlob(r, "image/jpeg", qualities[q]); });
      if (out.size <= 1400000) break;
    }
    var data = await new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsDataURL(out);
    });
    return { part: { type: "image", data: data }, width: cw, height: ch, originalWidth: w, originalHeight: h, scale: w / cw };
  }
  ai.image = image;
  return {
    siteId: siteId,
    ai: ai,
    files: {
      upload: upload,
      list: function (folder, opts) {
        return call("/files", "GET", undefined, { folder: folder, mine: opts && opts.mine ? 1 : undefined })
          .then(function (r) { return r.files; });
      },
      url: function (id) { return base + "/file?site=" + encodeURIComponent(siteId) + "&id=" + encodeURIComponent(id); },
      link: function (id) {
        return call("/files", "GET", undefined, { id: id, link: 1 }).then(function (r) { return r.url; });
      },
      remove: function (id) {
        return call("/files", "DELETE", undefined, { id: id }).then(function () { return true; });
      },
    },
    list: function (collection, opts) {
      opts = opts || {};
      return call("/data", "GET", undefined, {
        collection: collection, where: opts.where, order: opts.order, sort: opts.sort, limit: opts.limit,
        offset: opts.offset, mine: opts.mine ? 1 : undefined,
      }).then(function (r) { return r.items; });
    },
    get: function (collection, id) {
      return call("/data", "GET", undefined, { collection: collection, id: id }).then(function (r) { return r.item; });
    },
    add: function (collection, values) {
      return call("/data", "POST", values || {}, { collection: collection }).then(function (r) { return r.item; });
    },
    update: function (collection, id, values) {
      return call("/data", "PATCH", values || {}, { collection: collection, id: id }).then(function (r) { return r.item; });
    },
    remove: function (collection, id) {
      return call("/data", "DELETE", undefined, { collection: collection, id: id }).then(function () { return true; });
    },
    call: function (name, opts) {
      opts = opts || {};
      return call("/call", "POST", opts.body === undefined ? {} : opts.body, { name: name, params: opts.params })
        .then(function (r) { return r.data; });
    },
    auth: {
      user: function () { var s = session(); return s && s.user ? s.user : null; },
      onChange: function (fn) {
        listeners.push(fn);
        return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
      },
      signUp: function (values) {
        values = values || {};
        return call("/auth", "POST", { action: "signup", email: values.email, password: values.password, name: values.name })
          .then(function (r) { setSession({ token: r.token, user: r.user }); return r.user; });
      },
      login: function (values) {
        values = values || {};
        return call("/auth", "POST", { action: "login", email: values.email, password: values.password })
          .then(function (r) { setSession({ token: r.token, user: r.user }); return r.user; });
      },
      changePassword: function (oldPassword, newPassword) {
        return call("/auth", "POST", { action: "change_password", old_password: oldPassword, new_password: newPassword })
          .then(function () { return true; });
      },
      refresh: function () {
        var s = session();
        if (!s || !s.token) return Promise.resolve(null);
        return call("/auth", "GET").then(function (r) { setSession({ token: s.token, user: r.user }); return r.user; })
          .catch(function (e) { if (e.status === 401) setSession(null); return null; });
      },
      logout: function () {
        var s = session();
        setSession(null);
        if (s && s.token) return call("/auth", "POST", { action: "logout", token: s.token }).then(function () {}, function () {});
        return Promise.resolve();
      },
    },
  };
}

export { createMahirData };
export default createMahirData;
