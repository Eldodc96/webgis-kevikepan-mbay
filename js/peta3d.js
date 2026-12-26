/* Peta 3D wilayah Mbay: citra satelit di atas relief tanah, bangunan sekitar dari OpenStreetMap, dan gedung hasil survei pada letaknya.
   Dimuat hanya saat dibuka. Memakai MapLibre GL untuk peta dan Three.js untuk bangunan. */
(function () {
  const T = window.THREE, KEL = 2 * Math.PI * 6371008.8, RAD = Math.PI / 180;
  const mx = (ln) => (ln + 180) / 360, my = (la) => (1 - Math.asinh(Math.tan(la * RAD)) / Math.PI) / 2;

  /* ---------- tinggi tanah (data/tinggi.js) ---------- */
  const N = 768, U0 = 6853, V0 = 4288; let H = null;
  async function bacaTinggi() {
    const i = new Image(); i.src = window.TINGGI; await i.decode();
    const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(i, 0, 0);
    const p = g.getImageData(0, 0, N, N).data; H = new Float32Array(N * N); for (let k = 0; k < N * N; k++) H[k] = (p[k * 4] * 256 + p[k * 4 + 1]) / 4;
  }
  function tinggi(x, y) { // x, y: koordinat mercator 0..1
    const u = Math.min(N - 1.001, Math.max(0, (x * 8192 - U0) * 128 - 0.5)), v = Math.min(N - 1.001, Math.max(0, (y * 8192 - V0) * 128 - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i;
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
  }
  async function ubin(p) {
    const [z, x, y] = p.url.replace("tinggi://", "").split("/").map(Number), n = 2 ** z, c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"), q = g.createImageData(256, 256);
    for (let j = 0, k = 0; j < 256; j++) for (let i = 0; i < 256; i++, k += 4) {
      const h = Math.round((tinggi((x + (i + 0.5) / 256) / n, (y + (j + 0.5) / 256) / n) + 32768) * 256); q.data[k] = h >> 16; q.data[k + 1] = (h >> 8) & 255; q.data[k + 2] = h & 255; q.data[k + 3] = 255;
    }
    g.putImageData(q, 0, 0); return { data: await (await new Promise((ya) => c.toBlob(ya, "image/png"))).arrayBuffer() };
  }

  /* ---------- bangunan sekitar: dinding dan atap pelana dari tapak ---------- */
  function rumah(A, tanah) {
    const R = A.r, n = R.length / 7, P = new Float32Array(n * 126), G = new Int8Array(n * 126), C = new Uint8Array(n * 126); let q = 0;
    const W = A.w.map((h, i) => (i ? [0, 2, 4].map((k) => parseInt(h.substr(k, 2), 16)) : [176, 180, 178]));
    const seg = (a, b, c, w) => {
      const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = c[0] - a[0], v = c[1] - a[1], t = c[2] - a[2]; let nx = y * t - z * v, ny = z * u - x * t, nz = x * v - y * u; const L = 127 / (Math.hypot(nx, ny, nz) || 1);
      for (const p of [a, b, c]) for (let k = 0; k < 3; k++) { P[q] = p[k]; G[q] = (k ? (k === 1 ? ny : nz) : nx) * L; C[q++] = w[k]; }
    };
    for (let i = 0; i < R.length; i += 7) {
      const x = R[i] / 10, y = R[i + 1] / 10, l = R[i + 2] / 20, w = R[i + 3] / 20, a = R[i + 4] * RAD, ca = Math.cos(a), sa = Math.sin(a), d = 222 + ((i * 7) % 24), dd = [d, d - 6, d - 17], wa = W[R[i + 6]];
      const t = (u, v) => tanah(x + u * ca - v * sa, y + u * sa + v * ca), dasar = Math.min(t(-l, -w), t(l, -w), t(-l, w), t(l, w)), h = dasar + R[i + 5] / 10, naik = Math.min(w * 0.42, 3.4), k = naik / w, o = 0.45, e = h - o * k;
      const V = (u, v, z) => [x + u * ca - v * sa, z, y + u * sa + v * ca], f = dasar - 1.5;
      for (const [p, r] of [[[-l, w], [l, w]], [[l, -w], [-l, -w]], [[l, w], [l, -w]], [[-l, -w], [-l, w]]]) { const p0 = V(...p, f), p1 = V(...r, f), p2 = V(...r, h), p3 = V(...p, h); seg(p0, p1, p2, dd); seg(p0, p2, p3, dd); }
      seg(V(l, w, h), V(l, -w, h), V(l, 0, h + naik), dd); seg(V(-l, -w, h), V(-l, w, h), V(-l, 0, h + naik), dd);
      const L = l + o, B = w + o, z = h + naik + 0.05;
      seg(V(-L, B, e), V(L, B, e), V(L, 0, z), wa); seg(V(-L, B, e), V(L, 0, z), V(-L, 0, z), wa); seg(V(L, -B, e), V(-L, -B, e), V(-L, 0, z), wa); seg(V(L, -B, e), V(-L, 0, z), V(L, 0, z), wa);
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("normal", new T.BufferAttribute(G, 3, true)); g.setAttribute("color", new T.BufferAttribute(C, 3, true));
    const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); m.frustumCulled = false; return m;
  }

  /* ---------- gedung survei: bentuk yang sama dengan tampilan bangunan 3D ---------- */
  const jauh = (R, x, y) => { const [a, b, c, d] = R.r, e = R.e; return Math.hypot(Math.max(a - e[0] - x, 0, x - c - e[2]), Math.max(b - e[1] - y, 0, y - d - e[3])); };
  const tengah = (d) => d.g.P.reduce((a, p) => [a[0] + p[0] / d.g.P.length, a[1] + p[1] / d.g.P.length], [0, 0]);
  function sebagian(b, ks) { // sebagian blok dari satu denah, dipakai bila blok pada denah tidak sejarak di lapangan
    const ikut = (x, y) => { let m = 0; b.R.forEach((R, i) => { if (jauh(R, x, y) < jauh(b.R[m], x, y)) m = i; }); return ks.includes(m); };
    const wi = b.W.map((w, i) => i).filter((i) => ikut((b.W[i][0] + b.W[i][2]) / 2, (b.W[i][1] + b.W[i][3]) / 2));
    return { ...b, R: ks.map((k) => b.R[k]), W: wi.map((i) => b.W[i]), O: b.O.filter((o) => wi.includes(o[0])).map((o) => [wi.indexOf(o[0]), ...o.slice(1)]), C: b.C.filter((c) => ikut(c[0], c[1])),
      D: b.D.filter((d) => (d.w === "dinding" ? wi.includes(d.wi) : ikut(...tengah(d)))).map((d) => (d.w === "dinding" ? { ...d, wi: wi.indexOf(d.wi), asli: d } : { ...d, asli: d })) };
  }
  function gabung(D) { // satu geometri berwarna per titik supaya ringan di ponsel
    const n = D.reduce((a, d) => a + d.g.attributes.position.count, 0), P = new Float32Array(n * 3), C = new Uint8Array(n * 3), garis = D[0]?.garis, G = garis ? null : new Float32Array(n * 3); let q = 0;
    for (const { g, w } of D) { const c = [w.r, w.g, w.b].map((v) => Math.round(v * 255)); P.set(g.attributes.position.array, q); if (G) G.set(g.attributes.normal.array, q); for (let k = 0; k < g.attributes.position.count * 3; k++) C[q + k] = c[k % 3]; q += g.attributes.position.count * 3; }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); if (G) g.setAttribute("normal", new T.BufferAttribute(G, 3)); g.setAttribute("color", new T.BufferAttribute(C, 3, true)); return g;
  }
  const ATAP = 0x2a6f92, WARNA = { ringan: 0x2f9be0, sedang: 0xe07a10, berat: 0xc01f2e };
  function survei(L0, A, tanah) {
    const M = {}; for (const k in window.Penampil3D.bahan) M[k] = window.Penampil3D.bahan[k](); M.atap.color.set(ATAP);
    const alas = new T.MeshLambertMaterial({ color: 0xb9b6ae }), isi = [], garis = [], retak = [], gd = [], blok = {}, rusak = [], pusat = {}, turun = new T.Raycaster(), BW = new T.Vector3(0, -1, 0);
    for (const o of L0) {
      const per = {}, S = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
      for (const [i, ks, x, y, a, cx, cy] of A.t[o.id] || []) {
        const b0 = o.B[i], b = { ...(ks ? sebagian(b0, ks) : b0), tanpaAtap: 0 }, g = new T.Group(); g.position.set(x, 0, y); g.rotation.y = a * RAD; g.updateMatrixWorld(true);
        let h = tanah(cx, cy), px0 = 1e9, px1 = -1e9, py0 = 1e9, py1 = -1e9;
        for (const R of b.R) for (const [u, v] of [[R.r[0], R.r[1]], [R.r[2], R.r[1]], [R.r[0], R.r[3]], [R.r[2], R.r[3]]]) { const p = new T.Vector3(u, 0, v).applyMatrix4(g.matrixWorld); h = Math.max(h, tanah(p.x, p.z)); px0 = Math.min(px0, u); px1 = Math.max(px1, u); py0 = Math.min(py0, v); py1 = Math.max(py1, v); S.x0 = Math.min(S.x0, p.x); S.x1 = Math.max(S.x1, p.x); S.z0 = Math.min(S.z0, p.z); S.z1 = Math.max(S.z1, p.z); }
        h += 0.35; g.position.y = h;
        const alat = Object.create(window.Penampil3D.prototype); alat.atap = []; alat.semua = true; alat.titik = []; alat.nama = []; alat.lapisan = document.createElement("div"); g.updateMatrixWorld(true); alat.gedung({ ...b, D: b.D.map((d) => ({ ...d, f: [], asli: d.asli || d })) }, g, M, i);
        for (const R of b.R) { const e = R.e.map((v) => (v > 5 ? 0 : v)), q = new T.BoxGeometry(R.r[2] - R.r[0] + e[0] + e[2] + 0.5, 2.6, R.r[3] - R.r[1] + e[1] + e[3] + 0.5); q.translate((R.r[0] - e[0] + R.r[2] + e[2]) / 2, -1.6, (R.r[1] - e[1] + R.r[3] + e[3]) / 2); g.add(new T.Mesh(q, alas)); }
        g.updateMatrixWorld(true); const atap = alat.atap.flatMap((a) => a.children.filter((m) => m.isMesh)), balik = g.matrixWorld.clone().invert();
        for (const t of alat.titik) { // kerusakan di dalam ruangan ditandai di atas atap, tepat di atas letaknya
          const p = t.ps.clone().addScaledVector(t.n, 0.18), q = t.ps.clone().addScaledVector(t.n, 0.4).applyMatrix4(balik), dalam = t.d.w !== "dinding" || b.R.some((R) => q.x > R.r[0] && q.x < R.r[2] && q.z > R.r[1] && q.z < R.r[3]);
          if (dalam) { turun.set(new T.Vector3(p.x, h + 60, p.z), BW); const k = turun.intersectObjects(atap, false)[0]; if (k) p.y = k.point.y + 0.35; }
          rusak.push({ id: o.id, i, d: t.d.asli, p, dalam });
        }
        g.traverse((m) => { if (!m.geometry) return; const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld); if (m.isLineSegments) garis.push({ g: q, w: m.material.color, garis: true }); else if (m.material.isMeshBasicMaterial) retak.push({ g: q, w: new T.Color(m.material.color) }); else { if (!q.attributes.normal) q.computeVertexNormals(); isi.push({ g: q, w: m.material.color }); } });
        const T1 = b.T + 3, kt = new T.Mesh(new T.BoxGeometry(px1 - px0 + 1, T1, py1 - py0 + 1).translate((px0 + px1) / 2, T1 / 2, (py0 + py1) / 2)); kt.applyMatrix4(g.matrixWorld); kt.updateMatrixWorld(true); kt.userData = { id: o.id, i }; gd.push(kt);
        for (const R of b.R) { const S8 = []; for (const u of [R.r[0] - R.e[0], R.r[2] + R.e[2]]) for (const t of [0, b.T + 2]) for (const v of [R.r[1] - R.e[1], R.r[3] + R.e[3]]) S8.push(new T.Vector3(u, t, v).applyMatrix4(g.matrixWorld)); (blok[o.id] = blok[o.id] || []).push(S8); }
        const luas = (px1 - px0) * (py1 - py0); if (!per[i] || luas > per[i].luas) per[i] = { luas, p: new T.Vector3(cx, h + b.T + (b.skirt ? 26 : 3.5), cy) };
      }
      const x = (S.x0 + S.x1) / 2, z = (S.z0 + S.z1) / 2; pusat[o.id] = { p: new T.Vector3(x, tanah(x, z), z), r: Math.max(S.x1 - S.x0, S.z1 - S.z0) / 2, per };
    }
    const m = new T.Mesh(gabung(isi), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), l = new T.LineSegments(gabung(garis), new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45 })); m.frustumCulled = l.frustumCulled = false;
    for (const k of retak) if (!k.g.attributes.normal) k.g.computeVertexNormals();
    const rt = new T.Mesh(gabung(retak), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), bt = bintik(rusak); rt.frustumCulled = false;
    return { m, l, rt, bt, gd, blok, rusak, pusat };
  }

  /* ---------- titik kerusakan: satu gambar untuk semua titik, tanpa foto ---------- */
  function bintik(D) {
    const P = new Float32Array(D.length * 3), C = new Float32Array(D.length * 3), I = new Float32Array(D.length), w = new T.Color();
    D.forEach((d, i) => { d.p.toArray(P, i * 3); w.set(WARNA[d.d.t]).toArray(C, i * 3); I[i] = d.dalam ? 1 : 0; });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(P, 3)); g.setAttribute("warna", new T.BufferAttribute(C, 3)); g.setAttribute("dalam", new T.BufferAttribute(I, 1));
    const m = new T.Points(g, new T.ShaderMaterial({ uniforms: { u: { value: 12 }, jr: { value: 1 } }, transparent: true,
      vertexShader: "attribute vec3 warna; attribute float dalam; uniform float u; uniform float jr; varying vec3 w; varying float a; void main() { w = warna; a = dalam; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= 0.00002 * gl_Position.w; gl_PointSize = u * clamp(jr / gl_Position.w, 0.4, 1.3); }",
      fragmentShader: "varying vec3 w; varying float a; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(d > 0.4 || (a > 0.5 && d < 0.17) ? vec3(1.0) : w, 1.0); }" }));
    m.frustumCulled = false; m.renderOrder = 3; return m;
  }

  /* ---------- pohon di sekitar titik survei, letaknya dibaca dari citra ---------- */
  function pohon(A, tanah, pusat) {
    const p = [], w = [], v = new T.Vector3(), acak = (x, y, z) => { const s = Math.sin(x * 91.7 + y * 47.3 + z * 13.1) * 4375.5; return s - Math.floor(s); };
    const taj = new T.IcosahedronGeometry(1, 1).attributes.position; // tajuk
    for (let i = 0; i < taj.count; i++) { v.fromBufferAttribute(taj, i); const k = 0.84 + 0.28 * acak(...v.toArray().map((q) => Math.round(q * 50) / 50)), g = 0.72 + 0.34 * (v.y * 0.5 + 0.5); p.push(v.x * k, 0.63 + v.y * 0.37 * k, v.z * k); w.push(g, g, g); }
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, b = a + Math.PI / 2, r = 0.09, q = (t, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; for (const t of [q(a, 0.4), q(b, 0.4), q(b, -0.12), q(a, 0.4), q(b, -0.12), q(a, -0.12)]) { p.push(...t); w.push(0.95, 0.62, 0.5); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("color", new T.Float32BufferAttribute(w, 3)); g.computeVertexNormals();
    const K = Object.keys(pusat), H = Object.fromEntries(K.map((k) => [k, []])), Q = A.p || [];
    for (let i = 0; i < Q.length; i += 4) {
      const x = Q[i] / 10, z = Q[i + 1] / 10, R = Math.min(3.9, (Q[i + 2] / 10) * 0.9); let m = K[0], d = 1e18; for (const k of K) { const e = (pusat[k].p.x - x) ** 2 + (pusat[k].p.z - z) ** 2; if (e < d) { d = e; m = k; } }
      H[m].push({ x, z, y: tanah(x, z), R, h: Math.min(6.6, R * 1.5 + 1.5) * (0.9 + 0.25 * acak(x, z, 1)), a: acak(z, x, 2) * 6.28, s: 1, c: A.q[Q[i + 3]] });
    }
    const mt = new T.MeshLambertMaterial({ vertexColors: true }), O = {}, c = new T.Color(), hj = new T.Color();
    for (const k of K) { const m = new T.InstancedMesh(g, mt, H[k].length); H[k].forEach((t, i) => { tegak(m, t, i); c.set("#" + t.c); const L = 0.62 + 0.62 * (c.r + c.g + c.b) / 3; m.setColorAt(i, c.lerp(hj.setRGB(0.4 * L * 1.25, 0.56 * L * 1.25, 0.3 * L * 1.25), 0.72)); }); m.frustumCulled = false; O[k] = { m, T: H[k] }; }
    return O;
  }
  const mP = new T.Matrix4(), qP = new T.Quaternion(), aP = new T.Vector3(0, 1, 0), pP = new T.Vector3(), sP = new T.Vector3();
  function tegak(m, t, i) { const l = 0.55 + 0.45 * t.s; m.setMatrixAt(i, mP.compose(pP.set(t.x, t.y, t.z), qP.setFromAxisAngle(aP, t.a), sP.set(t.R * l, t.h * t.s, t.R * l))); }

  /* ---------- gaya peta: citra satelit dan denah ---------- */
  function gaya(A, BT) {
    const garis = (a) => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; }, F = (g, p) => ({ type: "Feature", properties: p || {}, geometry: g }), K = (f) => ({ type: "geojson", data: { type: "FeatureCollection", features: f } });
    const lebar = (m, t) => ["interpolate", ["exponential", 2], ["zoom"], 12, Math.max(t, m / 18.9), 22, m / 0.01845], LB = [9, 6.5, 4.5, 3.5, 1.6], RUAS = [4, 3, 2, 1, 0];
    const jl = (id, tambah, w, t) => RUAS.map((k) => ({ id: id + k, type: "line", source: "jalan", filter: ["==", ["get", "k"], k], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": w, "line-width": lebar(LB[k] + tambah, (k > 2 ? 0.5 : 1.1) + t) } }));
    const denah = [
      { id: "laut", type: "fill", source: "laut", paint: { "fill-color": "#a9cddd" } },
      { id: "relief", type: "hillshade", source: "relief", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#6d7a6c", "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#8b9686" } },
      { id: "air", type: "line", source: "air", paint: { "line-color": "#8dbcd0", "line-width": lebar(5, 1) } }, ...jl("tepi", 1.6, "#b9bcb4", 0.8), ...jl("jalan", 0, "#ffffff", 0)];
    denah.forEach((l) => { l.layout = { ...l.layout, visibility: "none" }; });
    const ld = (t, k) => ["interpolate", ["exponential", 2], ["zoom"], 14, ["max", 0.8, ["*", ["+", ["get", "w"], t], 0.212]], 22, ["*", ["+", ["get", "w"], t], 54.2]];
    const dekat = [["pinggir", 1.1, "#efe9dc", 0.75], ["aspal", 0, ["case", ["==", ["get", "k"], 1], "#b79f7e", "#7f8385"], 0.92]].map(([id, t, w, o]) => ({ id, type: "line", source: "dekat", minzoom: 14, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": w, "line-opacity": o, "line-width": ld(t) } }));
    const dem = { type: "raster-dem", tiles: ["tinggi://{z}/{x}/{y}"], tileSize: 256, minzoom: 8, maxzoom: 13, encoding: "terrarium" };
    return { denah: denah.map((l) => l.id), dekat: dekat.map((l) => l.id), style: {
      version: 8,
      sources: {
        citra: { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, maxzoom: 18, attribution: "Citra &copy; Esri, Maxar, Earthstar Geographics" },
        tanah: { ...dem, attribution: 'Bangunan dan jalan &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> | Ketinggian: SRTM/USGS, Mapzen' }, relief: dem,
        jalan: { ...K(A.j.map(([k, a]) => F({ type: "LineString", coordinates: garis(a) }, { k }))) },
        dekat: K((A.d || []).map(([w, k, a]) => F({ type: "LineString", coordinates: garis(a) }, { w, k }))),
        air: K(A.a.map((a) => F({ type: "LineString", coordinates: garis(a) }))), laut: K(A.l.map((a) => F({ type: "Polygon", coordinates: [garis(a)] }))),
        batas: { ...K(BT ? [F({ type: "MultiLineString", coordinates: BT.mbay.flat().map((r) => { const q = r.map(([a, b]) => [b, a]); return [...q, q[0]]; }) })] : []), attribution: "Batas &copy; Badan Informasi Geospasial" },
      },
      layers: [{ id: "dasar", type: "background", paint: { "background-color": "#e4e8df" } }, { id: "citra", type: "raster", source: "citra", paint: { "raster-fade-duration": 150 } }, ...dekat, ...denah,
        { id: "batas0", type: "line", source: "batas", layout: { "line-join": "round" }, paint: { "line-color": "#1b2328", "line-opacity": 0.5, "line-width": 6 } }, { id: "batas", type: "line", source: "batas", layout: { "line-join": "round" }, paint: { "line-color": "#ffd23f", "line-width": 3 } }],
      terrain: { source: "tanah", exaggeration: 1 },
      sky: { "sky-color": "#8fb8d6", "horizon-color": "#dfe9ee", "fog-color": "#dfe9ee", "fog-ground-blend": 0.7, "horizon-fog-blend": 0.6, "sky-horizon-blend": 0.8, "atmosphere-blend": 0 },
    } };
  }

  /* ---------- penampil ---------- */
  window.Peta3D = async function (el, ops) {
    const A = window.AREA, { L0, BT } = ops, G = window.maplibregl; await bacaTinggi();
    const ox = mx(A.o[0]), oy = my(A.o[1]), s = 1 / (KEL * Math.cos(A.o[1] * RAD)), tanah = (x, z) => tinggi(ox + x * s, oy + z * s);
    const lnglat = (p) => [(ox + p.x * s) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (oy + p.z * s)))) / RAD];
    const sv = survei(L0, A, tanah), sc = new T.Scene(), kam = new T.Camera(); ph = pohon(A, tanah, sv.pusat); sc.add(rumah(A, tanah), sv.m, sv.l, sv.rt, sv.bt, ...Object.values(ph).map((q) => q.m));
    sc.add(new T.HemisphereLight(0xffffff, 0xb9b4a6, 0.78)); const mt = new T.DirectionalLight(0xfff4e0, 0.5); mt.position.set(-0.6, 1, 0.55); sc.add(mt);
    G.addProtocol("tinggi", ubin); const gy = gaya(A, BT), tkn = el.querySelector(".label3d"), kartu = el.querySelector(".kartu3d");
    const titik = L0.map((o) => sv.pusat[o.id]).filter(Boolean), kotak = titik.reduce((b, t) => b.extend(lnglat(t.p)), new G.LngLatBounds());
    const sempit = () => el.clientWidth < 600, utuh = () => ({ padding: sempit() ? { top: 90, bottom: 50, left: 30, right: 30 } : { top: 130, bottom: 60, left: 90, right: 90 }, pitch: 50, bearing: 0 });
    const peta = new G.Map({ container: el.querySelector(".kanvas3d"), style: gy.style, bounds: kotak, fitBoundsOptions: utuh(), minZoom: 10, maxZoom: 20, maxPitch: 78, maxBounds: [[121.08, -8.74], [121.5, -8.34]], attributionControl: false, antialias: true, dragRotate: true, locale: { "NavigationControl.ZoomIn": "Perbesar", "NavigationControl.ZoomOut": "Perkecil", "NavigationControl.ResetBearing": "Putar ke utara" } });
    peta.addControl(new G.NavigationControl({ visualizePitch: true }), "top-right"); peta.addControl(new G.AttributionControl({ compact: true }), "bottom-right"); peta.addControl(new G.ScaleControl({ maxWidth: 90 }), "bottom-right");
    let r = null, MP = null, lama = "", pilih = null, tampil = new Set(L0.map((o) => o.id));

    /* ---------- kamera ---------- */
    const DEPAN = { GKI: { bearing: 88, pitch: 75.5, zoom: 19, geser: [-4, 15] } }; // tampak depan gereja sebagai pembuka
    function kamera(id) {
      const q = sv.pusat[id], k = DEPAN[id];
      if (k) return { center: lnglat({ x: q.p.x + k.geser[0], z: q.p.z + (sempit() ? 0 : k.geser[1]) }), zoom: Math.max(18.3, k.zoom + Math.log2(Math.min(1.25, el.clientWidth / 1140))), pitch: k.pitch, bearing: k.bearing };
      const px = Math.min(el.clientWidth, el.clientHeight * 1.25), z = Math.log2((px * KEL * Math.cos(A.o[1] * RAD)) / (512 * Math.max(26, q.r) * 3.4));
      return { center: lnglat(q.p), zoom: Math.min(18.6, Math.max(16.4, z)), pitch: 58, bearing: -20, offset: [0, sempit() ? -35 : 0] };
    }
    if (ops.awal && sv.pusat[ops.awal]) { pilih = ops.awal; peta.jumpTo(kamera(pilih)); }

    /* ---------- pohon merendah bila menutupi gedung survei ---------- */
    let adaPohon = true, adaRusak = true;
    function aturPohon() {
      const w = el.clientWidth, h = el.clientHeight, z = peta.getZoom(), c = peta.getCenter(), cx = (mx(c.lng) - ox) / s, cz = (my(c.lat) - oy) / s, v = new T.Vector4(); let gerak = false;
      const ly = (x, y, t) => { v.set(x, y, t, 1).applyMatrix4(MP); return [((v.x / v.w + 1) / 2) * w, ((1 - v.y / v.w) / 2) * h, v.w]; };
      for (const id in ph) {
        const { m, T: D } = ph[id], q = sv.pusat[id].p; m.visible = adaPohon && z > 14.8 && Math.hypot(q.x - cx, q.z - cz) < 1100; if (!m.visible) continue;
        const K = z < 16 ? [] : (sv.blok[id] || []).map((k) => { const o = { a: 1e9, b: -1e9, c: 1e9, d: -1e9, w: 0 }; let blk = false; for (const t of k) { const r = ly(t.x, t.y, t.z); if (r[2] <= 0) blk = true; o.a = Math.min(o.a, r[0]); o.b = Math.max(o.b, r[0]); o.c = Math.min(o.c, r[1]); o.d = Math.max(o.d, r[1]); o.w += r[2] / 8; } return blk ? null : o; }).filter(Boolean);
        let ubah = false;
        D.forEach((t, i) => {
          let k = 1; if (K.length) { const [x, y, d] = ly(t.x, t.y, t.z), [, y1] = ly(t.x, t.y + t.h, t.z), r = d > 0 ? ((y - y1) / t.h) * t.R : 0; if (d > 0 && K.some((o) => d < o.w && x + r > o.a && x - r < o.b && y1 < o.d - 3 && y > o.c)) k = 0.2; }
          if (Math.abs(k - t.s) > 0.004) { t.s += (k - t.s) * 0.3; if (Math.abs(k - t.s) < 0.02) t.s = k; tegak(m, t, i); ubah = true; }
        });
        if (ubah) { m.instanceMatrix.needsUpdate = true; gerak = true; }
      }
      if (gerak) peta.triggerRepaint();
    }

    /* ---------- lapisan bangunan ---------- */
    peta.on("load", () => peta.addLayer({
      id: "gedung", type: "custom", renderingMode: "3d",
      onAdd(p, gl) { r = new T.WebGLRenderer({ canvas: p.getCanvas(), context: gl, antialias: true }); r.autoClear = false; },
      render(gl, m) {
        const e = peta.transform.elevation || 0; MP = new T.Matrix4().fromArray(m).multiply(new T.Matrix4().set(s, 0, 0, ox, 0, 0, s, oy, 0, s, 0, -e * s, 0, 0, 0, 1));
        kam.projectionMatrix.copy(MP); kam.projectionMatrixInverse.copy(MP).invert(); { const z = peta.getZoom(); sv.l.visible = z > 16; sv.rt.visible = adaRusak && z > 16; sv.bt.visible = adaRusak && z > 16.2; const U = sv.bt.material.uniforms, c = peta.getCenter(), x = (mx(c.lng) - ox) / s, y = (my(c.lat) - oy) / s; U.u.value = Math.min(15, 6 + (z - 16.2) * 2.8) * (sempit() ? 0.8 : 1) * (gl.drawingBufferWidth / el.clientWidth); U.jr.value = new T.Vector4(x, tanah(x, y), y, 1).applyMatrix4(MP).w; } aturPohon(); r.resetState(); r.render(sc, kam); r.resetState(); label();
      },
    }));

    /* ---------- nama lokasi dan gedung ---------- */
    const B = []; // {e, p, id, i}
    const buat = (k, isi, judul, f) => { const e = document.createElement("button"); e.type = "button"; e.className = k; e.innerHTML = isi; e.title = judul; e.onclick = f; e.hidden = true; tkn.append(e); return e; };
    for (const o of L0) {
      const q = sv.pusat[o.id]; if (!q) continue; const n = Object.keys(q.per).length;
      if (n > 1) for (const i in q.per) B.push({ id: o.id, i: +i, p: q.per[i].p, e: buat("nama", ops.esc(o.B[i].n), "Buka " + o.B[i].n, () => ops.gedung(o.id, +i)) });
      const tg = document.createElement("i"); tg.className = "tiang"; tkn.append(tg);
      B.push({ id: o.id, i: -1, tg, p: new T.Vector3(q.p.x, q.p.y + (n > 1 ? 9 : Object.values(q.per)[0].p.y - q.p.y), q.p.z), e: buat("pin", `<i>${ops.semua(o).length}</i><span>${ops.esc(ops.pendek(o))}</span>`, o.nm, () => ops.pilih(o.id)) });
    }
    // papan tombol dan kartu keterangan tidak boleh tertutup nama
    const halang = () => { const a = el.getBoundingClientRect(); return [...el.parentElement.querySelectorAll(".alat > *, .kartu3d, .maplibregl-ctrl-top-right .maplibregl-ctrl")].map((e) => e.getBoundingClientRect()).filter((b) => b.width).map((b) => ({ X: b.left - a.left, Y: b.top - a.top, w: b.width, h: b.height })); };
    function label() {
      const kunci = MP.elements.map((v) => v.toPrecision(7)).join() + el.clientWidth + el.clientHeight + [...tampil].length + pilih; if (kunci === lama) return; lama = kunci;
      const w = el.clientWidth, h = el.clientHeight, z = peta.getZoom(), v = new T.Vector4(), L = [], jadi = halang(); tkn.classList.toggle("sempit", sempit() && z < 14);
      for (const b of B) {
        v.set(b.p.x, b.p.y, b.p.z, 1).applyMatrix4(MP); const x = ((v.x / v.w + 1) / 2) * w, y = ((1 - v.y / v.w) / 2) * h, ada = tampil.has(b.id) && v.w > 0 && x > -20 && x < w + 20 && y > 20 && y < h + 30 && (b.i < 0 || (z > 16.2 && b.id === pilih) || z > 17);
        b.e.hidden = !ada; if (b.tg) b.tg.hidden = !ada; if (ada) L.push({ b, x, y, d: v.w });
      }
      L.sort((p, q) => (q.b.i >= 0) - (p.b.i >= 0) || q.y - p.y);
      for (const q of L) {
        q.w = q.b.e.offsetWidth; q.h = q.b.e.offsetHeight; const pin = q.b.i < 0; let X, Y;
        for (const geser of pin ? [0, -1, 1, -2, 2, -3] : [0]) { // bila tumpukan ke atas penuh, nama digeser ke samping
          X = Math.min(w - q.w - 4, Math.max(4, q.x - (pin ? 14 : q.w / 2) + geser * (q.w + 5))); Y = Math.min(h - q.h - 4, q.y - q.h - (pin ? 22 : 0));
          for (let n = 0; n < 40; n++) { const t = jadi.find((t) => X < t.X + t.w + 3 && t.X < X + q.w + 3 && Y < t.Y + t.h + 3 && t.Y < Y + q.h + 3); if (!t) break; Y = t.Y - q.h - 4; }
          if (Y >= 4) break;
        }
        if (Y < 4) { q.b.e.hidden = true; if (pin) q.b.tg.hidden = true; continue; } q.X = X; q.Y = Y; jadi.push(q);
        q.b.e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; q.b.e.style.zIndex = pin ? 5 : 6; q.b.e.classList.toggle("sorot", pin && q.b.id === pilih);
        if (pin) { const ax = Math.min(X + q.w - 14, Math.max(X + 14, q.x)), ay = Y + q.h - 4, dx = q.x - ax, dy = q.y - ay; q.b.tg.style.transform = `translate(${(ax - 1).toFixed(1)}px,${ay.toFixed(1)}px) rotate(${(-Math.atan2(dx, dy)).toFixed(4)}rad)`; q.b.tg.style.height = Math.hypot(dx, dy).toFixed(1) + "px"; }
      }
    }

    /* ---------- menyentuh gedung ---------- */
    const rc = new T.Raycaster();
    const sinar = (p) => { const x = (p.x / el.clientWidth) * 2 - 1, y = 1 - (p.y / el.clientHeight) * 2, a = new T.Vector3(x, y, -1).applyMatrix4(kam.projectionMatrixInverse), b = new T.Vector3(x, y, 1).applyMatrix4(kam.projectionMatrixInverse); rc.set(a, b.sub(a).normalize()); };
    const kena = (p) => { if (!MP) return null; sinar(p); return rc.intersectObjects(sv.gd, false)[0]?.object.userData || null; };
    function kenaRusak(p, jauh, teliti) { // titik kerusakan terdekat dari penunjuk
      if (!MP || !sv.bt.visible) return null; const v = new T.Vector4(), w = el.clientWidth, h = el.clientHeight, L = [];
      for (const k of sv.rusak) { v.set(k.p.x, k.p.y, k.p.z, 1).applyMatrix4(MP); if (v.w <= 0) continue; const x = ((v.x / v.w + 1) / 2) * w, y = ((1 - v.y / v.w) / 2) * h, d = Math.hypot(x - p.x, y - p.y); if (d < jauh) L.push({ k, d, x, y }); }
      L.sort((a, b) => a.d - b.d); if (!teliti) return L[0]?.k || null;
      return L.slice(0, 6).find((q) => { sinar(q); const t = rc.intersectObject(sv.m, false)[0]; return !t || t.distance > rc.ray.origin.distanceTo(q.k.p) - 0.5; })?.k || null; // yang tertutup dinding dilewati
    }
    function bukaRusak(k) {
      const d = k.d, o = L0.find((x) => x.id === k.id); kartu.hidden = false; lama = "";
      kartu.innerHTML = `<button type="button" class="tutup" aria-label="Tutup">&times;</button>${d.f.length ? `<img alt="Foto kerusakan" src="foto/kecil/${d.f[0]}.jpg">` : ""}<h3>${d.no}. ${ops.esc(d.j)}</h3><p>${o.B.length > 1 ? ops.esc(o.B[k.i].n) + ", " : ""}${ops.esc(ops.pendek(o))}. Tingkat ${d.t}, bagian ${ops.esc(d.k).toLowerCase()}, ${ops.ukuran(d)}. Biaya ${ops.biaya(d)}.</p><button type="button" class="tombol kuat">Lihat rincian</button>`;
      kartu.querySelector(".tutup").onclick = () => { kartu.hidden = true; }; kartu.querySelector(".kuat").onclick = () => ops.rusak(k.id, k.i, d.no);
    }
    peta.scrollZoom.setZoomRate(1 / 50); // kecepatan cubit
    window.Penampil3D.kendaliPutar(el, peta.getCanvas(), (t) => peta.getCanvasContainer().contains(t) || el.querySelector(".label3d").contains(t), (x, y) => peta.jumpTo({ bearing: peta.getBearing() + x, pitch: Math.max(0, Math.min(peta.getMaxPitch(), peta.getPitch() - y)) }));
    peta.on("click", (e) => { const t = kenaRusak(e.point, matchMedia("(pointer: coarse)").matches ? 20 : 11, true); if (t) { bukaRusak(t); return; } const k = kena(e.point); if (!k) return; if (pilih === k.id || peta.getZoom() > 16) ops.gedung(k.id, k.i); else ops.pilih(k.id); });
    peta.on("mousemove", (e) => (peta.getCanvas().style.cursor = kenaRusak(e.point, 10) || kena(e.point) ? "pointer" : ""));

    const api = {
      peta, sv, ph, kena, kenaRusak,
      ke(id, tanpaKartu) {
        pilih = id && sv.pusat[id] ? id : null; lama = ""; kartu.hidden = !pilih || !!tanpaKartu;
        if (!pilih) { peta.fitBounds(kotak, { ...utuh(), duration: 1600 }); return; }
        const o = L0.find((x) => x.id === id), D = ops.semua(o);
        kartu.innerHTML = `<button type="button" class="tutup" aria-label="Tutup">&times;</button><h3>${ops.esc(o.nm)}</h3><p>${ops.esc(o.ds)}. ${o.B.length} gedung, ${D.length} titik kerusakan. Perkiraan biaya perbaikan ${ops.rp(o.rab.jml)}.</p><button type="button" class="tombol kuat">Buka bangunan 3D</button>`;
        kartu.querySelector(".tutup").onclick = () => { kartu.hidden = true; }; kartu.querySelector(".kuat").onclick = () => ops.gedung(id, null);
        peta.flyTo({ ...kamera(id), duration: 2600 });
      },
      gaya(k) { peta.setLayoutProperty("citra", "visibility", k === "citra" ? "visible" : "none"); gy.denah.forEach((i) => peta.setLayoutProperty(i, "visibility", k === "citra" ? "none" : "visible")); gy.dekat.forEach((i) => peta.setLayoutProperty(i, "visibility", k === "citra" ? "visible" : "none")); },
      isi(k, ada) { if (k === "pohon") adaPohon = ada; else adaRusak = ada; peta.triggerRepaint(); },
      saring(a) { tampil = new Set(a); lama = ""; peta.triggerRepaint(); },
      ukur() { peta.resize(); },
    };
    await new Promise((ya) => (peta.loaded() ? ya() : peta.once("load", ya))); if (sempit()) el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"); return api;
  };
})();
