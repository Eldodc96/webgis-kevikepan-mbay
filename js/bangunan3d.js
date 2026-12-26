/* Penampil bangunan 3D: membentuk gedung dari data denah survei dan menaruh titik kerusakan. */
(function () {
  const WARNA = { ringan: 0x2f7fb5, sedang: 0xd9730d, berat: 0xb3202a };
  const T = window.THREE;

  const bahan = {
    dinding: () => new T.MeshLambertMaterial({ color: 0xefe7d6 }),
    kolom: () => new T.MeshLambertMaterial({ color: 0xc98a62 }),
    atap: () => new T.MeshLambertMaterial({ color: 0x8b9ba3, side: T.DoubleSide, transparent: true }),
    lantai: () => new T.MeshLambertMaterial({ color: 0xd8dad6 }),
    kaca: () => new T.MeshLambertMaterial({ color: 0x3d5866 }),
    pintu: () => new T.MeshLambertMaterial({ color: 0x7a4b2e }),
    merah: () => new T.MeshLambertMaterial({ color: 0xb5433a, side: T.DoubleSide }),
    garis: () => new T.LineBasicMaterial({ color: 0x6e5a3c, transparent: true, opacity: 0.55 }),
  };

  /* Trackpad: usap dua jari memutar ke samping dan ke atas/bawah, cubit memperbesar.
     Mouse: roda memperbesar, tahan tombol scroll lalu geser memutar.
     putar(mendatar, tegak) dalam derajat; cubit(besar) bila zoom cubitnya tidak diurus pustaka peta. */
  function kendaliPutar(el, kanvas, milik, putar, cubit) {
    let roda = false, akhir = 0, tekan = null;
    const batas = (v, m) => Math.max(-m, Math.min(m, v));
    el.addEventListener("wheel", (e) => {
      if (!e.isTrusted || !milik(e.target)) return; // yang diteruskan sendiri di bawah tidak diolah lagi
      if (e.timeStamp - akhir > 180) roda = e.deltaMode === 1 || (!e.deltaX && !!e.wheelDeltaY && e.wheelDeltaY % 120 === 0); // roda mouse melangkah per 120, trackpad halus
      akhir = e.timeStamp;
      if (!e.ctrlKey && roda && e.target === kanvas) return;
      const terus = (d, mode) => kanvas.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: d, deltaMode: mode, clientX: e.clientX, clientY: e.clientY, ctrlKey: e.ctrlKey }));
      e.preventDefault(); e.stopPropagation();
      if (e.ctrlKey) {
        const d = batas(e.deltaY, 25); if (cubit) { cubit(d); return; }
        for (let i = 0, n = Math.ceil(Math.abs(d) / 3.5); i < n; i++) terus(d / n, 0); return; // dipecah kecil agar pustaka peta mengenalinya sebagai cubit
      }
      if (roda) { terus(e.deltaY, e.deltaMode); return; } // penunjuk di atas label: zoom tetap jalan
      let x = batas(e.deltaX, 80), y = batas(e.deltaY, 80); // getaran kecil pada arah lain diabaikan
      if (Math.abs(y) < Math.abs(x) * 0.35) y = 0; else if (Math.abs(x) < Math.abs(y) * 0.35) x = 0;
      putar(-x * 0.35, -y * 0.2);
    }, { capture: true, passive: false });
    el.addEventListener("mousedown", (e) => { if (e.button === 1 && milik(e.target)) e.preventDefault(); }, true); // cegah gulir otomatis peramban
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 1 || e.pointerType === "touch" || !milik(e.target)) return;
      e.stopPropagation(); tekan = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); el.style.cursor = "grabbing";
    }, true);
    el.addEventListener("pointermove", (e) => {
      if (!tekan) return; if (!(e.buttons & 4)) { lepas(); return; }
      e.stopPropagation(); putar((e.clientX - tekan[0]) * 0.5, (e.clientY - tekan[1]) * 0.5); tekan = [e.clientX, e.clientY];
    }, true);
    const lepas = () => { tekan = null; el.style.cursor = ""; };
    el.addEventListener("pointerup", (e) => { if (tekan && e.button === 1) { e.stopPropagation(); lepas(); } }, true);
    el.addEventListener("pointercancel", lepas); el.addEventListener("lostpointercapture", lepas);
  }

  function Penampil(kanvas, lapisan) {
    this.el = kanvas; this.lapisan = lapisan;
    this.r = new T.WebGLRenderer({ canvas: kanvas, antialias: true, alpha: false });
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFSoftShadowMap;
    this.s = new T.Scene(); this.s.background = new T.Color(0xdfe8ec);
    this.k = new T.PerspectiveCamera(42, 1, 0.1, 1500);
    this.o = new T.OrbitControls(this.k, kanvas);
    this.o.enableDamping = false; this.o.maxPolarAngle = Math.PI * 0.495; this.o.zoomSpeed = 0.9;
    this.s.add(new T.HemisphereLight(0xffffff, 0xcfd0c8, 0.86));
    this.m = new T.DirectionalLight(0xfff6e6, 0.42); this.m.castShadow = true;
    this.m.shadow.mapSize.set(2048, 2048); this.m.shadow.bias = -0.0006; this.s.add(this.m); this.s.add(this.m.target);
    this.titik = []; this.modeFoto = true; this.pilih = null; this.onPilih = null; this.onTempat = null;
    this.o.addEventListener("change", () => this.minta());
    new ResizeObserver(() => this.ukur()).observe(kanvas.parentElement);
    kendaliPutar(kanvas.parentElement, kanvas, (t) => t === kanvas || lapisan.contains(t), (x, y) => {
      const v = this.k.position.clone().sub(this.o.target), b = new T.Spherical().setFromVector3(v), d = Math.PI / 180; this._t = (this._t || 0) + 1;
      b.theta -= x * d; b.phi = Math.max(0.02, Math.min(this.o.maxPolarAngle, b.phi - y * d));
      this.k.position.copy(this.o.target).add(v.setFromSpherical(b)); this.o.update(); this.minta();
    }, (d) => {
      const v = this.k.position.clone().sub(this.o.target); this._t = (this._t || 0) + 1;
      v.setLength(Math.max(1, Math.min(this.jari ? this.jari * 12 : 1e3, v.length() * Math.exp(d * 0.01)))); this.k.position.copy(this.o.target).add(v); this.o.update(); this.minta();
    });
    let turun = null;
    kanvas.addEventListener("pointerdown", (e) => (turun = [e.clientX, e.clientY]));
    kanvas.addEventListener("pointerup", (e) => {
      if (!turun || Math.hypot(e.clientX - turun[0], e.clientY - turun[1]) > 5) return;
      if (this.onTempat) this.sentuh(e);
    });
    this.ukur();
  }
  const P = Penampil.prototype;

  P.ukur = function () {
    const b = this.el.parentElement.getBoundingClientRect();
    if (!b.width || !b.height) return;
    this.lebar = b.width; this.tinggi = b.height;
    this.r.setSize(b.width, b.height, false); this.k.aspect = b.width / b.height; this.k.updateProjectionMatrix(); this.minta();
  };
  P.minta = function () {
    if (this._m) return; this._m = true;
    const f = () => { if (!this._m) return; this._m = false; this.gambar(); };
    requestAnimationFrame(f); setTimeout(f, 120);
  };
  P.gambar = function () { this.r.render(this.s, this.k); this.letakTitik(); };

  P.kosong = function () {
    if (this.g) { this.s.remove(this.g); this.g.traverse((x) => { x.geometry && x.geometry.dispose(); x.material && x.material.dispose && x.material.dispose(); }); }
    this.lapisan.innerHTML = ""; this.titik = []; this.nama = []; this.pilih = null; this.tembus = false; this.tnd = null;
  };

  /* ---------- pembentuk geometri ---------- */
  function dekat(a, b, t) { return Math.abs(a - b) <= (t || 0.35); }

  // Arah bubungan, tinggi bubungan, dan kemiringan tiap persegi atap
  function atapInfo(b, R) {
    const [x0, y0, x1, y1] = R.r, lx = x1 - x0, ly = y1 - y0;
    const arahX = b.at.arah === "x" || lx >= ly;
    const w = (arahX ? ly : lx) / 2;
    let naik = b.rise || w * Math.tan((b.at.s * Math.PI) / 180);
    if (Math.min(lx, ly) < 2.7) naik = Math.min(naik, 0.5);
    return { arahX, w, naik, limas: b.at.b === "Limas" };
  }

  // Titik puncak dinding (ampig) untuk dinding yang berada di ujung bubungan
  function puncakAmpig(b, W) {
    const pend = dekat(W[0], W[2], 0.1) ? "v" : dekat(W[1], W[3], 0.1) ? "h" : null;
    if (!pend || b.tanpaAtap && false) return null;
    for (const R of b.R) {
      const I = atapInfo(b, R); if (I.limas) continue;
      const [x0, y0, x1, y1] = R.r;
      const a = I.arahX && pend === "v" && (dekat(W[0], x0) || dekat(W[0], x1)) && Math.min(W[1], W[3]) >= y0 - 0.4 && Math.max(W[1], W[3]) <= y1 + 0.4;
      const c = !I.arahX && pend === "h" && (dekat(W[1], y0) || dekat(W[1], y1)) && Math.min(W[0], W[2]) >= x0 - 0.4 && Math.max(W[0], W[2]) <= x1 + 0.4;
      if (a || c) {
        const t = I.arahX ? (y0 + y1) / 2 : (x0 + x1) / 2;
        return (v) => Math.max(0, I.naik * (1 - Math.abs(v - t) / I.w));
      }
    }
    return null;
  }

  function dasar(W) {
    const dx = W[2] - W[0], dz = W[3] - W[1], L = Math.hypot(dx, dz) || 0.001;
    const u = new T.Vector3(dx / L, 0, dz / L), n = new T.Vector3(-dz / L, 0, dx / L);
    return { L, u, n, M: new T.Matrix4().makeBasis(u, new T.Vector3(0, 1, 0), n).setPosition(W[0], 0, W[1]) };
  }

  P.dinding = function (b, g, i, M) {
    const W = b.W[i], D = dasar(W), z0 = W[5] || 0, H = W[4] || b.T, tb = b.tb;
    if (D.L < 0.05 || H <= z0) return;
    const s = new T.Shape(), am = W[4] && W[4] !== b.T ? null : puncakAmpig(b, W);
    const tinggiDi = (x) => H + (am ? am(dekat(W[0], W[2], 0.1) ? W[1] + (W[3] - W[1]) * (x / D.L) : W[0] + (W[2] - W[0]) * (x / D.L)) : 0);
    const e = tb / 2;
    s.moveTo(-e, z0); s.lineTo(D.L + e, z0); s.lineTo(D.L + e, tinggiDi(D.L));
    if (am) for (let k = 19; k > 0; k--) s.lineTo((D.L * k) / 20, tinggiDi((D.L * k) / 20));
    s.lineTo(-e, tinggiDi(0)); s.closePath();
    const isi = [];
    for (const o of b.O) {
      if (o[0] !== i) continue;
      const a = Math.max(0.03, o[2]), c = Math.min(D.L - 0.03, o[2] + o[3]);
      const y = Math.max(z0 + 0.02, o[5]), t = Math.min(H - 0.06, o[5] + o[4]);
      if (c - a < 0.12 || t - y < 0.12) continue;
      if (isi.some((q) => a < q[1] + 0.01 && c > q[0] - 0.01 && y < q[3] + 0.01 && t > q[2] - 0.01)) continue;
      isi.push([a, c, y, t, o[1]]);
      const h = new T.Path(); h.moveTo(a, y); h.lineTo(a, t); h.lineTo(c, t); h.lineTo(c, y); h.closePath(); s.holes.push(h);
    }
    const G = new T.ExtrudeGeometry(s, { depth: tb, bevelEnabled: false }); G.translate(0, 0, -tb / 2); G.applyMatrix4(D.M);
    const m = new T.Mesh(G, M.dinding); m.castShadow = m.receiveShadow = true; m.userData.dinding = i; m.userData.gd = b; g.add(m);
    g.add(new T.LineSegments(new T.EdgesGeometry(G, 25), M.garis));
    for (const [a, c, y, t, pintu] of isi) {
      const q = new T.BoxGeometry(c - a, t - y, pintu ? 0.05 : 0.03); q.translate((a + c) / 2, (y + t) / 2, 0); q.applyMatrix4(D.M);
      const x = new T.Mesh(q, pintu ? M.pintu : M.kaca); x.receiveShadow = true; g.add(x);
      if (!pintu && c - a > 0.9) {
        const n = Math.max(2, Math.round((c - a) / 0.7));
        for (let k = 0; k <= n; k++) { const v = new T.BoxGeometry(0.05, t - y, 0.07); v.translate(a + ((c - a) * k) / n, (y + t) / 2, 0); v.applyMatrix4(D.M); g.add(new T.Mesh(v, M.pintu)); }
      }
    }
  };

  function bidang(V, mat) {
    const G = new T.BufferGeometry(), p = [];
    for (const q of V) for (let k = 1; k < q.length - 1; k++) p.push(...q[0], ...q[k], ...q[k + 1]);
    G.setAttribute("position", new T.Float32BufferAttribute(p, 3)); G.computeVertexNormals();
    const m = new T.Mesh(G, mat); m.castShadow = true; return m;
  }

  P.atapGedung = function (b, g, M) {
    const A = new T.Group(); A.name = "atap";
    const H = b.T, ov = Math.min(b.at.o, 1);
    for (const R of b.R) {
      const I = atapInfo(b, R), [x0, y0, x1, y1] = R.r, e = R.e;
      // koordinat lokal: s sepanjang bubungan, t melintang
      const S0 = I.arahX ? x0 : y0, S1 = I.arahX ? x1 : y1, T0 = I.arahX ? y0 : x0, T1 = I.arahX ? y1 : x1;
      const es0 = I.arahX ? e[0] : e[1], es1 = I.arahX ? e[2] : e[3], et0 = I.arahX ? e[1] : e[0], et1 = I.arahX ? e[3] : e[2];
      const k = I.naik / I.w, tm = (T0 + T1) / 2, y = H + 0.06;
      const V = (s, t, h) => (I.arahX ? [s, h, t] : [t, h, s]);
      const turun = (d) => (d < 0.01 ? 0 : Math.min(k, Math.max(0.08, (H - 2.5) / (d + ov))));
      const a = S0 - ov - es0, z = S1 + ov + es1, u = I.limas ? Math.min(I.w, (S1 - S0) / 2) : -ov;
      const pk = y + I.naik + 0.02, F = [];
      const r0 = I.limas ? S0 + u : a, r1 = I.limas ? S1 - u : z, ek = y - ov * k;
      if (I.limas) {
        F.push([V(a, T0 - ov, ek), V(z, T0 - ov, ek), V(r1, tm, pk), V(r0, tm, pk)]);
        F.push([V(a, T1 + ov, ek), V(r0, tm, pk), V(r1, tm, pk), V(z, T1 + ov, ek)]);
        F.push([V(a, T0 - ov, ek), V(r0, tm, pk), V(a, T1 + ov, ek)]);
        F.push([V(z, T0 - ov, ek), V(z, T1 + ov, ek), V(r1, tm, pk)]);
        for (const [q, ar] of [[et0, -1], [et1, 1]]) if (q) { const tt = ar < 0 ? T0 : T1, kt = turun(q); F.push([V(a, tt + ar * ov, ek), V(z, tt + ar * ov, ek), V(z, tt + ar * (q + ov), ek - q * kt * 0.6), V(a, tt + ar * (q + ov), ek - q * kt * 0.6)]); }
      } else {
        for (const [q, ar] of [[et0, -1], [et1, 1]]) {
          const tt = ar < 0 ? T0 : T1;
          if (q) {
            const kt = turun(q);
            F.push([V(a, tm, pk), V(z, tm, pk), V(z, tt, y), V(a, tt, y)]);
            F.push([V(a, tt, y), V(z, tt, y), V(z, tt + ar * (q + ov), y - (q + ov) * kt), V(a, tt + ar * (q + ov), y - (q + ov) * kt)]);
          } else F.push([V(a, tm, pk), V(z, tm, pk), V(z, tt + ar * ov, ek), V(a, tt + ar * ov, ek)]);
        }
      }
      const m = bidang(F, M.atap); m.receiveShadow = true; A.add(m);
      // alur seng
      const G = []; const lp = I.limas ? 0 : 1;
      if (lp) for (let s = a + 0.6; s < z; s += 0.9) { G.push(...V(s, tm, pk + 0.015)); G.push(...V(s, T0, y + 0.015)); G.push(...V(s, tm, pk + 0.015)); G.push(...V(s, T1, y + 0.015)); }
      G.push(...V(r0, tm, pk + 0.02), ...V(r1, tm, pk + 0.02));
      const LG = new T.BufferGeometry(); LG.setAttribute("position", new T.Float32BufferAttribute(G, 3));
      A.add(new T.LineSegments(LG, new T.LineBasicMaterial({ color: 0x5f7079, transparent: true, opacity: 0.35 })));
    }
    if (b.skirt) {
      const [x0, y0, x1, y1, h] = b.skirt, r = b.R[0].r, q = h + 0.5;
      A.add(bidang([
        [[x0, h, y0], [x0, h, y1], [r[0], q, r[3]], [r[0], q, r[1]]], [[x1, h, y0], [r[2], q, r[1]], [r[2], q, r[3]], [x1, h, y1]],
        [[x0, h, y1], [x1, h, y1], [r[2], q, r[3]], [r[0], q, r[3]]]], M.atap));
      const pi = (cx, cz, l, a, t, seg, mt) => { const c = new T.ConeGeometry(l, t, seg); c.rotateY(Math.PI / seg); c.translate(cx, a + t / 2, cz); const m = new T.Mesh(c, mt || M.merah); m.castShadow = true; A.add(m); };
      const salib = (cx, cz, a, t) => { for (const [w, h2, y] of [[0.12, t, a + t / 2], [t * 0.55, 0.12, a + t * 0.68]]) { const c = new T.BoxGeometry(w, h2, 0.12); c.translate(cx, y, cz); A.add(new T.Mesh(c, M.kolom)); } };
      pi(16.2, 9.47, 3.7, 20.5, 6.3, 8); salib(16.2, 9.47, 26.6, 1.4);
      for (const cx of [11.3, 21.1]) { pi(cx, 6.97, 1.7, 19, 3.4, 4); salib(cx, 6.97, 22.2, 1); }
      for (const cx of [4.35, 28.05]) { pi(cx, 6.9, 1.6, 9.8, 1.6, 8, M.atap); salib(cx, 6.9, 11.3, 0.8); }
      for (const cx of [2.15, 30.25]) { pi(cx, 24.57, 1.2, 11.8, 1.4, 8, M.atap); salib(cx, 24.57, 13.1, 0.8); }
      A.add(bidang([[[9.6, 4.35, 0.9], [22.8, 4.35, 0.9], [22.8, 4.65, 6], [9.6, 4.65, 6]]], M.atap));
      A.add(bidang([[[7.7, 8.7, 50.57], [24.7, 8.7, 50.57], [24.9, 8.3, 54.7], [20.1, 8.1, 56.8], [12.3, 8.1, 56.8], [7.5, 8.3, 54.7]]], M.atap));
    }
    g.add(A); this.atap.push(A);
  };

  // B: daftar gedung; letak: [timur, selatan, putaran] tiap gedung bila seluruh lokasi ditampilkan
  P.muat = function (B, letak) {
    this.kosong(); this.B = B; this.b = B[0]; this.semua = !!letak; this.atap = [];
    const g = (this.g = new T.Group()), M = {}; for (const k in bahan) M[k] = bahan[k]();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const ikut = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    this.kel = B.map((b, i) => {
      const q = new T.Group(); if (letak) { const [x, z, a] = letak[i]; q.position.set(x, 0, z); q.rotation.y = (a * Math.PI) / 180; }
      q.updateMatrixWorld(true); g.add(q); const s = (x, y) => { const v = new T.Vector3(x, 0, y).applyMatrix4(q.matrixWorld); ikut(v.x, v.z); };
      b.W.forEach((w) => { s(w[0], w[1]); s(w[2], w[3]); }); b.C.forEach((c) => s(c[0], c[1])); return q;
    });
    this.kotak = { x0, y0, x1, y1 }; const H = Math.max(...B.map((b) => Math.max(b.T, ...b.W.map((w) => w[4] || 0))));
    // tanah
    const R0 = Math.max(x1 - x0, y1 - y0, 10), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const tn = new T.Mesh(new T.CircleGeometry(R0 * (letak ? 1.15 : 1.7), 64), new T.MeshLambertMaterial({ color: 0xa9b59a })); tn.rotation.x = -Math.PI / 2; tn.position.set(cx, -0.31, cy); tn.receiveShadow = true; g.add(tn);
    this.kr = []; this.s.add(g); B.forEach((b, i) => this.gedung(b, this.kel[i], M, i));
    // matahari
    const L = R0 * 0.9 + H; this.m.position.set(cx - L * 0.7, L * 1.3, cy + L * 0.9); this.m.target.position.set(cx, 0, cy);
    const sc = this.m.shadow.camera; sc.left = sc.bottom = -L; sc.right = sc.top = L; sc.near = 0.5; sc.far = L * 5; sc.updateProjectionMatrix();
    this.pusat = new T.Vector3(cx, H * 0.35, cy); this.jari = Math.hypot(x1 - x0, y1 - y0, H) / 2;
    this.modeAtap(this.modeA || "tampil"); this.awal();
  };

  P.gedung = function (b, g, M, i) {
    // lantai per bagian gedung + teras
    for (const R of b.R) {
      const [a, c, d, f] = R.r, e = R.e.map((v) => (v > 5 ? 0 : v));
      const q = new T.BoxGeometry(d - a + e[0] + e[2] + 0.7, 0.3, f - c + e[1] + e[3] + 0.7); q.translate((a - e[0] + d + e[2]) / 2, -0.155, (c - e[1] + f + e[3]) / 2);
      const m = new T.Mesh(q, M.lantai); m.receiveShadow = true; g.add(m); g.add(new T.LineSegments(new T.EdgesGeometry(q), M.garis));
    }
    b.W.forEach((w, i) => this.dinding(b, g, i, M));
    b.C.forEach((c) => {
      let t = Math.min(c[2], b.T); if (this.diTeras(b, c)) t = Math.max(2.3, Math.min(t, this.diTeras(b, c)));
      const q = new T.BoxGeometry(c[3] + 0.02, t, c[4] + 0.02); q.translate(c[0], t / 2, c[1]); const m = new T.Mesh(q, M.kolom); m.castShadow = m.receiveShadow = true; g.add(m);
    });
    if (b.box) for (const [c, z0, z1, q] of b.box) {
      if (c !== 4 && c !== 3) continue;
      const px = q.map((p) => p[0]), pz = q.map((p) => p[1]); const w = Math.max(...px) - Math.min(...px), l = Math.max(...pz) - Math.min(...pz);
      const G = new T.BoxGeometry(Math.max(w, 0.24), z1 - z0, Math.max(l, 0.24)); G.translate((Math.max(...px) + Math.min(...px)) / 2, (z0 + z1) / 2, (Math.max(...pz) + Math.min(...pz)) / 2); g.add(new T.Mesh(G, c === 3 ? M.pintu : M.kaca));
    }
    if (!b.tanpaAtap) this.atapGedung(b, g, M);
    const kr = new T.Group(); g.add(kr); b.D.forEach((d) => this.kerusakan(d, b, kr, g, i));
    if (this.semua) {
      const r = b.R[0].r, e = document.createElement("button"); e.type = "button"; e.className = "nama"; e.textContent = b.n; e.title = "Buka " + b.n + " saja";
      e.onclick = (ev) => { ev.stopPropagation(); this.onGedung && this.onGedung(i); }; this.lapisan.appendChild(e);
      this.nama.push({ e, ps: new T.Vector3((r[0] + r[2]) / 2, b.T + atapInfo(b, b.R[0]).naik + 1.2, (r[1] + r[3]) / 2).applyMatrix4(g.matrixWorld) });
    }
  };

  P.diTeras = function (b, c) {
    for (const R of b.R) { const [x0, y0, x1, y1] = R.r; if (c[0] >= x0 - 0.3 && c[0] <= x1 + 0.3 && c[1] >= y0 - 0.3 && c[1] <= y1 + 0.3) return 0; }
    for (const R of b.R) {
      const I = atapInfo(b, R), [x0, y0, x1, y1] = R.r, k = I.naik / I.w, ov = Math.min(b.at.o, 1);
      const d = I.arahX ? Math.max(y0 - c[1], c[1] - y1) : Math.max(x0 - c[0], c[0] - x1), e = I.arahX ? (c[1] < y0 ? R.e[1] : R.e[3]) : (c[0] < x0 ? R.e[0] : R.e[2]);
      const sj = I.arahX ? c[0] >= x0 - 1 && c[0] <= x1 + 1 : c[1] >= y0 - 1 && c[1] <= y1 + 1;
      if (sj && d > 0 && d <= e + 0.2) return b.T - d * Math.min(k, Math.max(0.08, (b.T - 2.5) / (e + ov)));
    }
    return b.T;
  };

  /* ---------- kerusakan ---------- */
  function acak(n) { let x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function retak(P0, benih) { // garis retak dibuat bergerigi halus
    const o = [];
    for (let i = 0; i < P0.length - 1; i++) {
      const [a, b] = [P0[i], P0[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.22));
      for (let k = 0; k < n; k++) { const t = k / n, j = k ? (acak(benih + i * 17 + k) - 0.5) * 0.1 : 0; o.push([a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / L) * j, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / L) * j]); }
    }
    o.push(P0[P0.length - 1]); return o;
  }
  P.kerusakan = function (d, b, kr, g, gi) {
    const P0 = d.g.P, w = d.t === "ringan" ? 0.045 : d.t === "sedang" ? 0.07 : 0.1;
    const mt = new T.MeshBasicMaterial({ color: WARNA[d.t], side: T.DoubleSide, transparent: true, opacity: d.v ? 0.45 : 1, polygonOffset: true, polygonOffsetFactor: -2 });
    const md = new T.MeshBasicMaterial({ color: WARNA[d.t], side: T.DoubleSide, transparent: true, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const G = new T.Group(); let ps, n;
    const c = P0.reduce((a, p) => [a[0] + p[0] / P0.length, a[1] + p[1] / P0.length], [0, 0]);
    if (d.w === "dinding") {
      const D = dasar(b.W[d.wi]), ar = d.s === "B" ? -1 : 1, off = ar * (b.tb / 2 + 0.025);
      n = D.n.clone().multiplyScalar(ar);
      const pt = (x, y) => new T.Vector3(x, y, off).applyMatrix4(D.M);
      if (d.g.t === "area" && P0.length > 2) {
        const G2 = new T.ShapeGeometry(new T.Shape(P0.map((p) => new T.Vector2(p[0], p[1])))); G2.translate(0, 0, off); G2.applyMatrix4(D.M); G.add(new T.Mesh(G2, md));
        this.pita(G, [...P0, P0[0]].map((p) => pt(...p)), n, 0.03, mt);
      } else if (P0.length > 1) this.pita(G, retak(P0, d.no).map((p) => pt(...p)), n, w, mt);
      else { const q = new T.CircleGeometry(0.16, 20); q.translate(P0[0][0], P0[0][1], off); q.applyMatrix4(D.M); G.add(new T.Mesh(q, md)); }
      ps = pt(c[0], c[1]);
    } else {
      const pl = d.k === "Plafon" || d.w === "atap", h = pl ? b.T - 0.03 : d.k === "Lantai" ? 0.03 : d.w === "pondasi" ? 0.02 : Math.min(1.4, b.T / 2);
      n = new T.Vector3(0, 1, 0); const hh = (p) => (pl && !b.skirt && this.diTeras(b, p) ? Math.min(h, this.diTeras(b, p) - 0.12) : h); ps = new T.Vector3(c[0], hh(c), c[1]);
      if (P0.length > 2) {
        const G2 = new T.ShapeGeometry(new T.Shape(P0.map((p) => new T.Vector2(p[0], p[1])))); G2.rotateX(Math.PI / 2); const q = G2.attributes.position; for (let k = 0; k < q.count; k++) q.setY(k, hh([q.getX(k), q.getZ(k)])); G.add(new T.Mesh(G2, md));
        this.pita(G, [...P0, P0[0]].map((p) => new T.Vector3(p[0], hh(p), p[1])), n, 0.05, mt);
      } else { const q = new T.BoxGeometry(0.34, pl ? 0.1 : h * 1.9, 0.34); q.translate(c[0], pl ? h : h, c[1]); G.add(new T.Mesh(q, md)); }
    }
    kr.add(G); if (this.semua) { ps.applyMatrix4(g.matrixWorld); n = n.clone().transformDirection(g.matrixWorld); }
    const e = document.createElement("button"); e.type = "button"; e.className = "titik t-" + d.t + (d.v ? " cek" : ""); e.setAttribute("aria-label", "Kerusakan nomor " + d.no + (this.semua ? " pada " + b.n : "") + ", " + d.j);
    e.innerHTML = '<span class="no">' + d.no + "</span>" + (d.f.length ? '<img alt="" loading="lazy" src="foto/kecil/' + d.f[0] + '.jpg">' : "");
    e.onclick = (ev) => { ev.stopPropagation(); this.onPilih && this.onPilih(d); }; this.lapisan.appendChild(e);
    this.titik.push({ d, b, ps, n, e, G, berat: { berat: 3, sedang: 2, ringan: 1 }[d.t] });
  };
  P.pita = function (G, V, n, w, mt) { // pita datar mengikuti garis
    const p = [];
    for (let i = 0; i < V.length - 1; i++) {
      const a = V[i], b = V[i + 1], t = b.clone().sub(a); if (t.lengthSq() < 1e-8) continue;
      const s = t.clone().normalize().cross(n).multiplyScalar(w / 2), x = t.normalize().multiplyScalar(w * 0.3), a0 = a.clone().sub(x), b0 = b.clone().add(x);
      const q = [a0.clone().add(s), a0.clone().sub(s), b0.clone().sub(s), b0.clone().add(s)];
      for (const k of [0, 1, 2, 0, 2, 3]) p.push(q[k].x, q[k].y, q[k].z);
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); G.add(new T.Mesh(g, mt));
  };

  P.saring = function (f) { this.titik.forEach((t) => { t.sembunyi = !f(t.d); t.G.visible = !t.sembunyi; }); this.minta(); };

  P.letakTitik = function () {
    const v = new T.Vector3(), pakai = [], L = this.lebar, H = this.tinggi, foto = this.modeFoto;
    const U = this.titik.map((t) => {
      v.copy(t.ps).project(this.k); const ke = this.k.position.clone().sub(t.ps);
      const hadap = t.d.w === "dinding" ? ke.normalize().dot(t.n) > 0.05 : true;
      return { t, x: ((v.x + 1) / 2) * L, y: ((1 - v.y) / 2) * H, ok: v.z < 1 && v.x > -1.02 && v.x < 1.02 && v.y > -1.02 && v.y < 1.02 && !t.sembunyi && this.kel[this.B.indexOf(t.b)].visible, hadap, j: this.k.position.distanceTo(t.ps) };
    }).sort((a, b) => (b.t.d === this.pilih) - (a.t.d === this.pilih) || b.hadap - a.hadap || b.t.berat - a.t.berat || a.j - b.j);
    const s = this.semua ? 38 : 52; this.lapisan.classList.toggle("semua", !!this.semua);
    for (const q of U) {
      const st = q.t.e.style, pil = q.t.d === this.pilih; if (!q.ok) { st.display = "none"; continue; }
      let besar = foto && q.t.d.f.length && (q.hadap || pil);
      if (besar && !pil && pakai.some((p) => Math.abs(p[0] - q.x) < s && Math.abs(p[1] - q.y) < s)) besar = false;
      if (besar) pakai.push([q.x, q.y]);
      st.display = ""; st.transform = "translate(" + q.x.toFixed(1) + "px," + q.y.toFixed(1) + "px)";
      q.t.e.classList.toggle("besar", !!besar); q.t.e.classList.toggle("balik", !q.hadap && !pil); q.t.e.classList.toggle("aktif", pil);
      st.zIndex = pil ? 9999 : (besar ? 4000 : 1000) + Math.round(2000 / (q.j + 1));
    }
    // nama gedung; yang bertumpuk digeser ke atas
    const N = this.nama.map((q) => { v.copy(q.ps).project(this.k); return { q, x: ((v.x + 1) / 2) * L, y: ((1 - v.y) / 2) * H, ok: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && !this.pilih }; }).sort((a, b) => b.y - a.y), ada = [];
    for (const n of N) {
      const st = n.q.e.style; st.display = n.ok ? "" : "none"; if (!n.ok) continue;
      const w = n.q.e.offsetWidth, h = n.q.e.offsetHeight; let k = 0, t;
      while (k++ < 9 && (t = ada.find((p) => Math.abs(p.x - n.x) < (p.w + w) / 2 + 3 && Math.abs(p.y - n.y) < h + 2))) n.y = t.y - h - 3;
      n.x = Math.min(L - w / 2 - 4, Math.max(w / 2 + 4, n.x));
      ada.push({ x: n.x, y: n.y, w }); st.transform = "translate(" + n.x.toFixed(1) + "px," + n.y.toFixed(1) + "px) translate(-50%,-50%)";
    }
  };

  /* ---------- kamera ---------- */
  P.terbang = function (pos, tgt, cepat) {
    const p0 = this.k.position.clone(), t0 = this.o.target.clone(), mulai = performance.now(), lama = cepat || matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650, id = (this._t = (this._t || 0) + 1);
    const lk = () => {
      if (id !== this._t) return; const a = lama ? Math.min(1, (performance.now() - mulai) / lama) : 1, e = 1 - Math.pow(1 - a, 3);
      this.k.position.lerpVectors(p0, pos, e); this.o.target.lerpVectors(t0, tgt, e); this.o.update(); this.minta();
      if (a < 1) { let s = false; const f = () => { if (!s) { s = true; lk(); } }; requestAnimationFrame(f); setTimeout(f, 60); }
    }; lk();
  };
  P.awal = function () {
    const K = this.kotak, lx = K.x1 - K.x0, ly = K.y1 - K.y0, D = (this.jari * 1.02) / Math.tan(((this.k.fov / 2) * Math.PI) / 180) / Math.min(1, this.k.aspect * 0.95);
    // lihat dari sisi yang paling banyak kerusakannya di luar gedung, bila seimbang dari depan
    let sx = 0, sy = 0; const cx = (K.x0 + K.x1) / 2, cy = (K.y0 + K.y1) / 2;
    this.titik.forEach((t) => { if (t.d.w !== "dinding") return; const dx = t.ps.x - cx, dy = t.ps.z - cy; if (t.n.x * dx + t.n.z * dy > 0) { sx += t.n.x * t.berat; sy += t.n.z * t.berat; } });
    let a = lx >= ly ? [0.45, sy < 0 ? -1 : 1] : [sx < 0 ? -1 : 1, 0.45]; if (this.b.skirt) a = [-0.62, -1];
    if (this.semua) a = [0.18, 1]; // utara di atas, seperti pada peta
    const n = Math.hypot(...a), tg0 = this.semua ? 0.74 : 0.46, dt = Math.sqrt(1 - tg0 * tg0) * (this.semua ? 1 : 0.969), ar = new T.Vector3((a[0] / n) * dt, tg0, (a[1] / n) * dt), H = this.b.skirt ? 24 : Math.max(...this.B.map((b) => b.T + Math.max(0, ...b.R.map((R) => atapInfo(b, R).naik))));
    // jarak kamera terdekat yang masih memuat seluruh gedung
    const c = new T.PerspectiveCamera(this.k.fov, this.k.aspect, 0.1, 2000), sd = [];
    if (this.semua) this.B.forEach((b, i) => b.R.forEach((R) => { const [x0, z0, x1, z1] = R.r, e = R.e || [0, 0, 0, 0]; for (const x of [x0 - e[0] - 1, x1 + e[2] + 1]) for (const y of [0, b.T]) for (const z of [z0 - e[1] - 1, z1 + e[3] + 1]) sd.push(new T.Vector3(x, y, z).applyMatrix4(this.kel[i].matrixWorld)); }));
    else for (const x of [K.x0, K.x1]) for (const y of [0, H]) for (const z of [K.y0, K.y1]) sd.push(new T.Vector3(x, y, z));
    const tg = new T.Vector3(cx, H * 0.4, cy); let j = D * 0.3;
    for (; j < D * 4; j *= 1.04) { c.position.copy(tg).addScaledVector(ar, j); c.lookAt(tg); c.updateMatrixWorld(); if (sd.every((q) => { const v = q.clone().project(c); return v.z < 1 && Math.abs(v.x) < 0.88 && Math.abs(v.y) < 0.8; })) break; }
    if (this.semua) { // geser ke tengah layar lalu dekatkan
      const kanan = new T.Vector3(ar.z, 0, -ar.x).normalize(), muka = new T.Vector3(-ar.x, 0, -ar.z).normalize(), lihat = () => { c.position.copy(tg).addScaledVector(ar, j); c.lookAt(tg); c.updateMatrixWorld(); const X = [], Y = []; sd.forEach((q) => { const v = q.clone().project(c); X.push(v.x); Y.push(v.y); }); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; };
      const al = document.querySelector(".alat"), at = al ? al.offsetTop + al.offsetHeight + 26 : 0, bw = 56, th = this.tinggi, sela = (2 * (th - at - bw)) / th, geser = (at - bw) / th; // ruang bebas di antara tombol atas dan bawah
      const tt = Math.tan(((this.k.fov / 2) * Math.PI) / 180);
      for (let i = 0; i < 12; i++) {
        const b = lihat(); tg.addScaledVector(kanan, ((b[0] + b[1]) / 2) * j * tt * this.k.aspect).addScaledVector(muka, (((b[2] + b[3]) / 2 + geser) * j * tt) / tg0);
        const q = lihat(); j *= Math.min(1.25, Math.max(0.8, Math.max((q[1] - q[0]) / 1.76, (q[3] - q[2]) / sela)));
      }
    }
    this.terbang(tg.clone().addScaledVector(ar, j), tg, true);
  };
  P.jarak = function (d) { const X = d.g.P.map((p) => p[0]), Y = d.g.P.map((p) => p[1]); return Math.max(4.5, Math.hypot(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) * 1.5); };
  P.keKerusakan = function (d) {
    this.pilih = d; const t = this.titik.find((q) => q.d === d); if (!t) { this.minta(); return; }
    let pos;
    if (d.w === "dinding") { const j = this.jarak(d); pos = t.ps.clone().add(t.n.clone().multiplyScalar(j)); pos.y = Math.max(1.2, t.ps.y + 0.9); pos.add(new T.Vector3(t.n.z, 0, -t.n.x).multiplyScalar(1.4)); }
    else pos = t.ps.clone().add(new T.Vector3(5, d.k === "Plafon" ? 9 : 5, 7).applyQuaternion(this.kel[this.B.indexOf(t.b)].quaternion).multiplyScalar(Math.max(1, this.jarak(d) / 9)));
    this.tembus = true; this.modeAtap(this.modeA); this.sembul(t); this.singkirkan(t, pos); this.terbang(pos, t.ps.clone());
  };
  // gedung lain yang menghalangi pandangan disembunyikan selama satu kerusakan dilihat
  P.singkirkan = function (t, pos) {
    const ar = t.ps.clone().sub(pos), rj = ar.length(), rc = new T.Raycaster(pos, ar.normalize(), 0, rj);
    this.kel.forEach((q, i) => {
      const b = this.B[i]; if (b === t.b) return; const p = q.worldToLocal(pos.clone());
      const dalam = b.R.some(({ r, e }) => { const o = e || [0, 0, 0, 0]; return p.x > r[0] - o[0] - 1.5 && p.x < r[2] + o[2] + 1.5 && p.z > r[1] - o[1] - 1.5 && p.z < r[3] + o[3] + 1.5; }) && p.y < b.T + 6;
      const M = []; q.traverse((x) => { if (x.isMesh) M.push(x); });
      if (dalam || rc.intersectObjects(M, false).length) q.visible = false;
    });
  };
  // dinding yang menghalangi pandangan dibuat tembus
  P.sembul = function (t) {
    (this.kel || []).forEach((q) => (q.visible = true));
    this.g.traverse((x) => { if (x.userData.asli) { x.material.dispose(); x.material = x.userData.asli; x.userData.asli = null; } });
    if (!t || t.d.w !== "dinding") return;
    const ps = t.ps.clone().add(t.n.clone().multiplyScalar(this.jarak(t.d))); ps.y = Math.max(1.2, t.ps.y + 0.9); ps.add(new T.Vector3(t.n.z, 0, -t.n.x).multiplyScalar(1.4));
    const ar = t.ps.clone().sub(ps), rj = ar.length(), rc = new T.Raycaster(ps, ar.normalize(), 0, rj - 0.2);
    const obj = this.kel.flatMap((q) => q.children).filter((x) => x.userData.dinding !== undefined && !(x.userData.gd === t.b && x.userData.dinding === t.d.wi));
    rc.intersectObjects(obj).forEach((h) => this.bening(h.object));
    // titik kamera di luar ruang: dinding di sekitar garis pandang ikut dibuka
    obj.forEach((o) => { o.geometry.boundingBox || o.geometry.computeBoundingBox(); if (o.geometry.boundingBox.clone().expandByScalar(0.6).containsPoint(o.worldToLocal(ps.clone()))) this.bening(o); });
  };
  P.bening = function (o) { if (o.userData.asli) return; o.userData.asli = o.material; o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.15; o.material.depthWrite = false; };
  P.lepas = function () { this.pilih = null; this.tembus = false; this.sembul(null); this.modeAtap(this.modeA); };

  P.modeAtap = function (m) { // tampil | tembus | buka
    this.modeA = m;
    const o = m === "buka" ? 0 : m === "tembus" || this.tembus ? 0.13 : 1;
    for (const A of this.atap || []) { A.visible = o > 0;
    A.traverse((x) => { if (x.material) { x.material.transparent = true; x.material.opacity = x.isLine ? Math.min(0.35, o) : o; x.material.depthWrite = o === 1; } if (x.isMesh) x.castShadow = o === 1; }); }
    this.minta();
  };

  P.sentuh = function (e) { // memilih tempat pada gedung untuk laporan baru
    const b = this.el.getBoundingClientRect(), rc = new T.Raycaster();
    rc.setFromCamera(new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.k);
    const h = rc.intersectObjects(this.kel.flatMap((q) => [...q.children.filter((x) => x.isMesh), ...(this.modeA === "tampil" ? q.children.filter((x) => x.name === "atap").flatMap((A) => A.children.filter((x) => x.isMesh)) : [])]), false)[0]; if (!h) return;
    // letak disimpan menurut denah gedungnya sendiri
    let q = h.object; while (!this.kel.includes(q)) q = q.parent; const c = q.worldToLocal(h.point.clone()); this.tandai(h.point.toArray()); this.onTempat([c.x, c.y, c.z].map((v) => +v.toFixed(2)), this.kel.indexOf(q));
  };
  P.tandai = function (c) {
    if (this.tnd) this.g.remove(this.tnd); this.tnd = null; if (c) { this.tnd = new T.Mesh(new T.SphereGeometry(0.18, 20, 14), new T.MeshBasicMaterial({ color: 0x6b3fa0 })); this.tnd.position.set(...c); this.g.add(this.tnd); } this.minta();
  };
  Penampil.bahan = bahan; Penampil.kendaliPutar = kendaliPutar; window.Penampil3D = Penampil;
})();
