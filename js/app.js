/* Halaman WebGIS: peta lokasi, bangunan 3D, laporan kerusakan, RAB, dan cara perbaikan. */
(function () {
  const D = window.DATA, L0 = D.L, HS = D.HS, CARA = D.CARA, $ = (q) => document.querySelector(q);
  const TK = ["ringan", "sedang", "berat"], URUT = { berat: 0, sedang: 1, ringan: 2 };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rp = (n) => "Rp " + Math.round(n).toLocaleString("id-ID"), ang = (n, d = 2) => Number(n).toLocaleString("id-ID", { maximumFractionDigits: d });
  const semua = (o) => o.B.flatMap((b) => b.D), KUNCI = "webgis-mbay-laporan";
  const kecil = (f) => "foto/kecil/" + f + ".jpg", besar = (f) => "foto/" + f + ".jpg";
  const st = { o: null, b: 0, all: false, tab: "rusak", d: null, t: new Set(TK), rab: "semua", lapor: null };
  let tampil3d = null;
  // st.all: seluruh gedung pada lokasi ditampilkan sekaligus menurut letaknya di citra satelit (data/letak.js)
  const LETAK = window.LETAK || {}, bisaSemua = (o) => !!o && o.B.length > 1 && LETAK[o.id]?.length === o.B.length;
  const tampilB = () => (st.all ? st.o.B : [st.o.B[st.b]]), tampilD = () => tampilB().flatMap((b) => b.D), indukD = (d) => st.o.B.findIndex((b) => b.D.includes(d));

  /* ---------- laporan baru (tersimpan di peramban ini) ---------- */
  const bacaLap = () => { try { return JSON.parse(localStorage.getItem(KUNCI)) || []; } catch { return []; } };
  const simpanLap = (a) => localStorage.setItem(KUNCI, JSON.stringify(a));

  /* ---------- peta ---------- */
  const nD = L0.reduce((a, o) => a + semua(o).length, 0), nB = L0.reduce((a, o) => a + o.B.length, 0);
  $("#ringkas").textContent = L0.length + " lokasi, " + nB + " gedung, " + nD + " titik kerusakan. Perkiraan biaya perbaikan " + rp(L0.reduce((a, o) => a + o.rab.jml, 0)) + ".";
  const JN = ["Semua", "Gereja", "Biara", "TK", "SD", "SMP", "SMA"], kel = (o) => (o.jn === "Kapela" ? "Gereja" : o.jn); let jn = "Semua";
  $("#jenis").innerHTML = JN.map((j) => `<button type="button" data-j="${j}" aria-pressed="${j === jn}">${j === "Gereja" ? "Gereja & kapela" : j}</button>`).join("");
  $("#jenis").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; jn = b.dataset.j; document.querySelectorAll("#jenis button").forEach((x) => x.setAttribute("aria-pressed", x === b)); daftar(); };
  $("#cari").oninput = () => daftar();
  const cocok = (o) => (jn === "Semua" || kel(o) === jn) && (o.nm + " " + o.ds).toLowerCase().includes($("#cari").value.trim().toLowerCase());

  function daftar() {
    const a = L0.filter(cocok);
    $("#lokasi").innerHTML = a.map((o) => `<li><button type="button" data-id="${o.id}"><img loading="lazy" alt="" src="${kecil(o.f[0] || semua(o).find((d) => d.f.length)?.f[0])}"><div><b>${esc(o.nm)}</b><span>${semua(o).length} kerusakan, ${rp(o.rab.jml)}</span></div></button></li>`).join("") || `<li class="kosong">Tidak ada lokasi yang cocok. Ubah kata pencarian atau pilih Semua.</li>`;
    pasangPin(a); area && area.saring(a.map((o) => o.id));
  }
  $("#lokasi").onclick = (e) => { const b = e.target.closest("button"); if (b) location.hash = ($("#area").hidden ? "" : "3d/") + b.dataset.id; };
  for (const [ev, on] of [["mouseover", true], ["mouseout", false]]) $("#lokasi").addEventListener(ev, (e) => { const b = e.target.closest("button"); if (b && pin[b.dataset.id]) pin[b.dataset.id].m.getElement()?.classList.toggle("sorot", on); });

  const peta = L.map("peta", { zoomControl: false, zoomSnap: 0.5 });
  L.control.zoom({ position: "topright", zoomInTitle: "Perbesar", zoomOutTitle: "Perkecil" }).addTo(peta);
  const citra = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 20, maxNativeZoom: 17, attribution: "Citra &copy; Esri, Maxar, Earthstar Geographics" });
  const jalan = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { maxZoom: 20, maxNativeZoom: 17, attribution: "Peta &copy; Esri" });
  citra.addTo(peta); 
  // batas wilayah (data/batas.js), digambar di bawah titik lokasi
  peta.createPane("batas").style.zIndex = 350; peta.createPane("nama").style.zIndex = 360; peta.getPane("nama").style.pointerEvents = "none";
  const BT = window.BATAS, tulisan = (t, p, c) => L.marker(p, { pane: "nama", interactive: false, keyboard: false, icon: L.divIcon({ className: "wilayah" + c, html: `<b>${esc(t)}</b>`, iconSize: [0, 0] }) });
  const gb = { pane: "batas", interactive: false, lineJoin: "round" }, sumber = "Batas wilayah &copy; Badan Informasi Geospasial";
  const mbay = L.layerGroup(BT ? [L.polygon(BT.mbay, { ...gb, color: "#1b2328", opacity: 0.55, weight: 7, fill: false }), L.polygon(BT.mbay, { ...gb, color: "#ffd23f", weight: 3.5, fillColor: "#ffd23f", fillOpacity: 0.07, attribution: sumber }), tulisan("Mbay", [-8.5335, 121.2215], " utama")] : []);
  const desa = L.layerGroup(BT ? [L.polyline(BT.garis, { ...gb, color: "#1b2328", opacity: 0.45, weight: 3.5 }), L.polyline(BT.garis, { ...gb, color: "#fff", weight: 1.5, attribution: sumber }), ...BT.nama.map(([n, k, a, b]) => tulisan((k ? "Kel. " : "Desa ") + n, [a, b], ""))] : []);
  if (BT) mbay.addTo(peta);
  L.control.layers({ "Citra satelit": citra, "Peta jalan": jalan }, BT ? { '<i class="garis k"></i>Batas Mbay': mbay, '<i class="garis"></i>Batas desa/kelurahan': desa } : null, { collapsed: innerWidth < 800 }).addTo(peta); L.control.scale({ imperial: false }).addTo(peta);
  peta.fitBounds([...L0.map((o) => [o.lat, o.lng]), ...(BT ? BT.mbay[0][0] : [])], { paddingTopLeft: [40, 50], paddingBottomRight: [40, 50] });
  const lap = L.layerGroup().addTo(peta), pin = {}; let aktif = [];
  const pendek = (o) => o.nm.replace("Gereja Paroki Yesus Kerahiman Ilahi", "Gereja Kerahiman Ilahi").replace("Kapela Stasi ", "Kapela ").replace("Biara Susteran ", "Biara ").replace("SMPS Katolik", "SMPK").replace("SMAS Katolik", "SMAK").replace(" Marapokot", kel(o) === "Gereja" ? "" : " Marapokot").replace(" Tonggurambang", "").replace(" Mbay", "");
  function pasangPin(a) {
    lap.clearLayers(); for (const k in pin) delete pin[k]; aktif = a;
    for (const o of a) {
      const g = L.polyline([], { color: "#fff", weight: 2, interactive: false }).addTo(lap);
      const t = L.circleMarker([o.lat, o.lng], { radius: 5, color: "#fff", weight: 2, fillColor: "#b3202a", fillOpacity: 1 }).addTo(lap);
      const m = L.marker([o.lat, o.lng], { icon: L.divIcon({ className: "pin", html: `<i>${semua(o).length}</i><span>${esc(pendek(o))}</span>`, iconSize: null }), title: o.nm, alt: o.nm, keyboard: true }).addTo(lap);
      const buka = () => (location.hash = o.id); m.on("click", buka); t.on("click", buka); m.on("keypress", (e) => e.originalEvent.key === "Enter" && buka());
      pin[o.id] = { g, m, o };
    }
    renggang();
  }
  // Nama lokasi yang berdekatan digeser supaya tidak bertumpuk; garis putih menunjuk letak aslinya
  function renggang() {
    peta.getContainer().classList.toggle("sempit", peta.getSize().x < 600 && peta.getZoom() < 14.5);
    const z = peta.getPixelBounds(peta.getCenter()), kiri = (p, w) => p.x + 12 + w > z.max.x && p.x < z.max.x && p.x - 12 - w > z.min.x;
    const S = aktif.map((o) => { const p = peta.project([o.lat, o.lng]), w = (pin[o.id].m.getElement()?.offsetWidth || 150) + 6; return { o, a: p, x: kiri(p, w) ? p.x - 12 - w : p.x + 12, y: p.y - 14, w, k: kiri(p, w) }; }).sort((a, b) => a.y - b.y);
    for (let n = 0; n < 120; n++) {
      let ada = false;
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
        const p = S[i], q = S[j]; if (p.x < q.x + q.w && q.x < p.x + p.w && Math.abs(p.y - q.y) < 32) { const d = (32 - Math.abs(p.y - q.y)) / 2 + 0.5; if (p.y <= q.y) { p.y -= d; q.y += d; } else { p.y += d; q.y -= d; } ada = true; }
      }
      if (!ada) break;
    }
    for (const s of S) { const P = pin[s.o.id]; P.m.setLatLng(peta.unproject([s.x, s.y])); P.g.setLatLngs([[s.o.lat, s.o.lng], peta.unproject([s.k ? s.x + s.w - 14 : s.x + 12, s.y + 14])]); }
  }
  peta.on("zoomend moveend resize", renggang);

  /* ---------- peta 3D wilayah (js/peta3d.js), dimuat saat pertama dibuka ---------- */
  let area = null, siapArea = null, gayaArea = "citra", asal = null; const PEMBUKA = "GKI";
  const skrip = (src, integrity) => new Promise((ya, tidak) => { const s = document.createElement("script"); s.src = src; if (integrity) { s.integrity = integrity; s.crossOrigin = "anonymous"; } s.onload = ya; s.onerror = () => { s.remove(); tidak(new Error(src)); }; document.head.append(s); });
  async function muatArea() {
    const u = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl", c = document.createElement("link"); c.rel = "stylesheet"; c.href = u + ".css"; c.integrity = "sha256-V2sIX92Uh6ZaGSFTKMHghsB85b9toJtmazgG09AI2uk="; c.crossOrigin = "anonymous"; document.head.prepend(c);
    await Promise.all([window.maplibregl || skrip(u + ".js", "sha256-vpYzxNhw4m+zfxz+XFp3GBZnEUAD6hYgeseFDY2ordE="), window.AREA || skrip("data/area.js?v=2"), window.TINGGI || skrip("data/tinggi.js?v=1"), window.Peta3D || skrip("js/peta3d.js?v=4")]);
    area = await Peta3D($("#area"), { L0, BT, semua, pendek, esc, rp, ukuran, biaya, awal: tujuan().id, rusak: (id, i, no) => (location.hash = id + "/" + (i + 1) + "/" + no), pilih: (id) => (location.hash = "3d/" + id), gedung: (id, i) => (location.hash = id + (i === null ? "" : "/" + (i + 1))) });
    area.saring(L0.filter(cocok).map((o) => o.id)); if (gayaArea !== "citra") area.gaya(gayaArea);
  }
  // tanpa alamat khusus, peta 3D dibuka di depan Gereja Kerahiman Ilahi
  const tujuan = () => { const [a, b] = location.hash.slice(1).split("/"); return a === "3d" ? { id: L0.some((o) => o.id === b) ? b : null, kartu: true } : { id: PEMBUKA, kartu: false }; };
  function modePeta(tiga) {
    const baru = $("#area").hidden; $("#peta").hidden = tiga; $("#area").hidden = !tiga; $("#p-gaya").hidden = $("#p-isi").hidden = $("#p-utuh").hidden = !tiga;
    document.querySelectorAll("#p-mode [data-p]").forEach((b) => b.setAttribute("aria-pressed", (b.dataset.p === "3d") === tiga));
    if (!tiga) { peta.invalidateSize(); return; }
    const q = tujuan(); if (area) { area.ukur(); if (q.id || !baru) area.ke(q.id, !q.kartu); return; }
    const t = $(".tunggu3d"); t.hidden = false; t.textContent = "Memuat peta 3D";
    siapArea = siapArea || muatArea(); siapArea.then(() => { t.hidden = true; const q = tujuan(); area.ukur(); if (q.id && q.kartu) area.ke(q.id); }).catch((e) => {
      console.error(e); siapArea = null; t.innerHTML = 'Peta 3D tidak dapat dimuat. Periksa sambungan internet, lalu coba lagi.<div><button type="button" class="tombol kuat">Coba lagi</button> <button type="button" class="tombol">Buka peta biasa</button></div>'; const [u, v] = t.querySelectorAll("button"); u.onclick = () => modePeta(true); v.onclick = () => (location.hash = "peta");
    });
  }
  $("#p-mode").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.p) location.hash = b.dataset.p === "3d" ? "3d" : "peta"; else if (b.id === "p-utuh") { if (location.hash === "#3d") area && area.ke(null); else location.hash = "3d"; }
    else if (b.dataset.i) { const ada = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", ada); area && area.isi(b.dataset.i, ada); if (b.dataset.i === "rusak") document.querySelectorAll(".ket3d .rs").forEach((x) => (x.hidden = !ada)); }
    else { gayaArea = b.dataset.g; document.querySelectorAll("#p-gaya button").forEach((x) => x.setAttribute("aria-pressed", x === b)); area && area.gaya(gayaArea); }
  };

  /* ---------- rute: kosong (3D di gereja pembuka), #peta, #3d, #3d/ID, #ID/gedung/kerusakan, atau #ID/semua/gedung-kerusakan ---------- */
  function rute() {
    const [id, b, n] = decodeURIComponent(location.hash.slice(1)).split("/"), o = L0.find((x) => x.id === id);
    if (!o) { $("#rinci").hidden = true; $("#beranda").hidden = false; st.o = null; asal = location.hash.slice(1); modePeta(id !== "peta"); document.title = "Peta Kerusakan Bangunan Kevikepan Mbay"; return; }
    const baru = st.o !== o, all = b === "semua" && bisaSemua(o), [gd, nd] = all ? (n || "").split("-") : [b, n];
    let i = +gd - 1; if (!(i >= 0 && i < o.B.length)) i = baru ? terparah(o) : st.b;
    const gg = baru || all !== st.all || (!all && i !== st.b) || !tampil3d; st.o = o; st.b = i; st.all = all;
    if (baru) { st.tab = "rusak"; st.rab = "semua"; }
    $("#beranda").hidden = true; $("#rinci").hidden = false; document.title = o.nm;
    kepala(); if (gg) muat3d();
    const d = o.B[i].D.find((x) => x.no === +nd) || null; st.d = d;
    if (tampil3d) { if (d) { if (!st.t.has(d.t)) { st.t.add(d.t); tingkat(); } tampil3d.keKerusakan(d); } else if (tampil3d.pilih) { tampil3d.lepas(); } }
    if (d) st.tab = "rusak"; isi();
  }
  const terparah = (o) => o.B.reduce((m, b, i) => (nilai(b) > nilai(o.B[m]) ? i : m), 0), nilai = (b) => b.D.reduce((a, d) => a + { ringan: 1, sedang: 3, berat: 8 }[d.t], 0);
  const alamat = (d) => st.o.id + (st.all ? "/semua" + (d ? "/" + (indukD(d) + 1) + "-" + d.no : "") : "/" + (st.b + 1) + (d ? "/" + d.no : ""));
  const ke = (d) => (location.hash = alamat(d));
  window.addEventListener("hashchange", rute);
  $("#kembali").onclick = () => { mati(); location.hash = asal ?? "3d/" + st.o.id; };
  $("#a-area").onclick = () => { mati(); location.hash = "3d/" + st.o.id; };

  function kepala() {
    const o = st.o, b = o.B[st.b];
    $("#r-nama").textContent = o.nm;
    $("#r-ket").innerHTML = "Desa/Kelurahan " + esc(o.ds) + `. <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${o.lat},${o.lng}">Buka di Google Maps</a>`;
    $("#gedung").innerHTML = o.B.length > 1 ? o.B.map((g, i) => `<button type="button" data-i="${i}" aria-current="${!st.all && g === b}">${esc(g.n)}<small>${g.D.length}</small></button>`).join("") : "";
    $("#gedung [aria-current=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    $("#a-semua").hidden = !bisaSemua(o); $("#a-semua").setAttribute("aria-pressed", st.all);
  }
  $("#gedung").onclick = (e) => { const b = e.target.closest("button"); if (b) { mati(); location.hash = st.o.id + "/" + (+b.dataset.i + 1); } };

  /* ---------- 3D ---------- */
  function muat3d() {
    if (!tampil3d) {
      try { tampil3d = new Penampil3D($("#kanvas"), $("#titik")); } catch (e) { $("#petunjuk").textContent = "Peramban ini tidak dapat menampilkan 3D. Daftar kerusakan dan RAB tetap bisa dibuka."; return; }
      tampil3d.onPilih = ke; tampil3d.onGedung = (i) => { mati(); location.hash = st.o.id + "/" + (i + 1); };
    }
    tampil3d.ukur(); tampil3d.muat(tampilB(), st.all ? LETAK[st.o.id] : null); st.t = new Set(TK); tingkat(); atap(tampil3d.modeA || "tampil");
  }
  function atap(m) { tampil3d && tampil3d.modeAtap(m); document.querySelectorAll("#a-atap button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === m)); $("#a-atap").hidden = !!st.o && tampilB().every((b) => b.tanpaAtap); }
  $("#a-atap").onclick = (e) => e.target.dataset.v && atap(e.target.dataset.v);
  $("#a-foto").onclick = (e) => { if (!tampil3d) return; tampil3d.modeFoto = !tampil3d.modeFoto; e.target.setAttribute("aria-pressed", tampil3d.modeFoto); tampil3d.minta(); };
  $("#a-awal").onclick = () => { if (st.d) ke(null); tampil3d && tampil3d.awal(); };
  $("#a-semua").onclick = () => { if (!bisaSemua(st.o)) return; mati(); location.hash = st.o.id + (st.all ? "/" + (st.b + 1) : "/semua"); };
  function tingkat() {
    const n = tampilD(); $("#a-tingkat").innerHTML = TK.map((t) => `<button type="button" class="t-${t}" data-t="${t}" aria-pressed="${st.t.has(t)}">${n.filter((d) => d.t === t).length} ${t}</button>`).join("");
    tampil3d && tampil3d.saring((d) => st.t.has(d.t));
  }
  $("#a-tingkat").onclick = (e) => { const t = e.target.dataset.t; if (!t) return; st.t.has(t) ? st.t.delete(t) : st.t.add(t); tingkat(); if (st.tab === "rusak" && !st.d) isi(); };

  /* ---------- panel ---------- */
  $("#tab").onclick = (e) => { const t = e.target.dataset.t; if (!t) return; mati(); st.tab = t; if (st.d) { st.d = null; history.replaceState(null, "", "#" + alamat(null)); tampil3d && tampil3d.lepas(); } isi(); };
  $("#tab").onkeydown = (e) => { const g = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!g) return; const b = [...e.currentTarget.children], n = b[(b.indexOf(document.activeElement) + g + b.length) % b.length]; n.focus(); n.click(); };
  function isi() {
    document.querySelectorAll("#tab button").forEach((b) => { const a = b.dataset.t === st.tab; b.setAttribute("aria-selected", a); b.tabIndex = a ? 0 : -1; });
    $("#isi").innerHTML = st.tab === "rusak" ? (st.d ? satu(st.d) : rusak()) : { rab, cara, foto, lapor }[st.tab](); $("#isi").scrollTop = 0;
    if (st.tab === "lapor") pasangLapor();
  }
  const ukuran = (d) => (d.a != null ? (d.a < 0.01 ? "< 0,01" : ang(d.a)) + " m²" : ang(d.p) + " m");
  const biaya = (d) => (d.x ? "Tidak dihitung" : d.v ? "Perlu dicek" : rp(d.b));
  const gmbr = (d) => (d.f.length ? `<img loading="lazy" alt="" src="${kecil(d.f[0])}">` : '<div class="tanpa">Tanpa foto</div>');
  const urutkan = (D) => D.filter((d) => st.t.has(d.t)).sort((a, b) => URUT[a.t] - URUT[b.t] || a.no - b.no), terurut = () => tampilB().flatMap((b) => urutkan(b.D));
  const barisD = (d) => `<button type="button" class="baris t-${d.t}" data-no="${d.no}" data-b="${indukD(d)}">${gmbr(d)}<div><b>${d.no}. ${esc(d.j)}</b><span><span class="cap">${d.t}</span> ${esc(d.k)}, ${esc(ukuran(d))}</span></div><span class="rp">${biaya(d)}</span></button>`;

  function rusak() {
    if (st.all) return (st.o.ct ? `<p class="catat">${esc(st.o.ct)}</p>` : "") + `<h3>Seluruh gedung</h3><p class="redup">${st.o.B.length} gedung, ${semua(st.o).length} titik kerusakan. Letak gedung dibaca dari citra satelit dan foto survei.</p>` +
      st.o.B.map((b) => { const a = urutkan(b.D); return `<h4>${esc(b.n)}</h4>` + (a.length ? a.map(barisD).join("") : `<p class="redup">${b.D.length ? "Semua tingkat kerusakan sedang disembunyikan." : "Tidak ada kerusakan yang tercatat."}</p>`); }).join("");
    const o = st.o, b = o.B[st.b], a = terurut(), k = [b.fg, b.th && "dibangun " + b.th, b.pa && "atap " + b.pa.toLowerCase()].filter(Boolean).join(", ");
    return (o.ct ? `<p class="catat">${esc(o.ct)}</p>` : "") + `<h3>${esc(b.n)}</h3>` + (k ? `<p class="redup">${esc(k[0].toUpperCase() + k.slice(1))}</p>` : "") +
      (a.length ? a.map(barisD).join("") : `<p class="redup" style="margin-top:12px">${b.D.length ? "Semua tingkat kerusakan sedang disembunyikan." : "Tidak ada kerusakan yang tercatat pada gedung ini."}</p>`);
  }
  function tabelBiaya(it) { return `<table><thead><tr><th>Pekerjaan</th><th>Volume</th><th>Jumlah</th></tr></thead><tbody>${it.map(([k, v]) => `<tr><td>${esc(HS[k].u)}<br><small>${rp(HS[k].h)} per ${esc(HS[k].s)}</small></td><td>${ang(v)} ${esc(HS[k].s)}</td><td>${rp(HS[k].h * v)}</td></tr>`).join("")}</tbody></table>`; }
  function satu(d) {
    const b = st.o.B[st.b], c = CARA[d.R], sisi = d.w === "dinding" ? "Dinding " + (d.wi + 1) + ", titik kerusakan setinggi " + ang(Math.max(0, d.g.P.reduce((a, p) => a + p[1], 0) / d.g.P.length), 1) + " m dari lantai" : { atap: "Bagian atas gedung", pondasi: "Kaki bangunan" }[d.w] || (d.k === "Plafon" ? "Plafon ruangan" : "Ditandai pada denah lantai");
    return `<div class="nav"><button type="button" data-ke="daftar">&larr; Semua kerusakan</button><span><button type="button" data-ke="-1" aria-label="Kerusakan sebelumnya">&lsaquo;</button> <button type="button" data-ke="1" aria-label="Kerusakan berikutnya">&rsaquo;</button></span></div>
      <h3>${d.no}. ${esc(d.j)}</h3>` +
      (d.f.length ? `<button type="button" class="fotobesar" data-foto="0"><img alt="Foto kerusakan nomor ${d.no}" src="${besar(d.f[0])}"></button>` : '<p class="redup">Kerusakan ini tidak memiliki foto.</p>') +
      (d.f.length > 1 ? `<div class="banyak">${d.f.map((f, i) => `<button type="button" data-foto="${i}" aria-label="Foto ${i + 1}"><img alt="" src="${kecil(f)}"></button>`).join("")}</div>` : "") +
      (d.v ? '<p class="catat">Kerusakan ini tidak terlihat pada fotonya. Periksa lagi di lapangan sebelum dihitung.</p>' : "") + (d.x ? `<p class="catat">${esc(d.x)}, jadi tidak masuk RAB.</p>` : "") +
      `<dl class="borang"><div><dt>Tingkat</dt><dd><span class="cap t-${d.t}">${d.t}</span></dd></div><div><dt>Bagian bangunan</dt><dd>${esc(d.k)}</dd></div>
       <div><dt>${d.a != null ? "Luas rusak" : "Panjang retak"}</dt><dd>${esc(ukuran(d))}${d.tk ? ' <small class="redup">(taksiran dari foto)</small>' : ""}</dd></div><div><dt>${d.c ? "Lebar celah" : "Tanggal survei"}</dt><dd>${d.c ? ang(d.c) + " mm" : tgl(st.o.tg)}</dd></div>
       <div class="penuh"><dt>Letak</dt><dd>${esc(b.n)}. ${sisi}</dd></div>${d.cat ? `<div class="penuh"><dt>Catatan</dt><dd>${esc(d.cat)}</dd></div>` : ""}</dl>` +
      (d.it.length ? `<h4>RAB perbaikan</h4>${tabelBiaya(d.it)}<table><tr class="total"><td>Jumlah</td><td>${rp(d.b)}</td></tr></table>` : "") +
      (c ? `<h4>Cara perbaikan: ${esc(c[0].toLowerCase())}</h4><ol class="langkah">${c[1].map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : "");
  }
  const tgl = (t) => { if (!t) return "–"; const x = new Date(t); return isNaN(x) ? esc(t) : x.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); };

  function gabung(B) { const m = {}; B.forEach((b) => b.D.forEach((d) => d.it.forEach(([k, v]) => (m[k] = (m[k] || 0) + v)))); return Object.keys(HS).filter((k) => m[k]).map((k) => [k, m[k]]); }
  function luar(D0) {
    const v = D0.filter((d) => d.v).length, x = D0.filter((d) => d.x).length, t = [];
    if (v) t.push(v + " kerusakan perlu dicek lagi di lapangan"); if (x) t.push(x + " kerusakan atap sedang ditangani dalam renovasi sekolah"); return t.length ? "Belum dihitung: " + t.join("; ") + "." : "";
  }
  function rab() {
    const o = st.o, s = st.rab === "semua" || o.B.length === 1, B = s ? o.B : [o.B[+st.rab]], it = gabung(B), j = B.reduce((a, b) => a + b.D.reduce((x, d) => x + d.b, 0), 0), l = luar(B.flatMap((b) => b.D));
    return `<h3>RAB perbaikan kerusakan</h3><p class="redup">Hanya memperbaiki bagian yang rusak, tanpa pekerjaan perkuatan. Kolom praktis dan balok latei dianggap sudah ada.</p>` +
      (o.B.length > 1 ? `<div class="lap"><label>Gedung<select id="pilihrab"><option value="semua">Semua gedung</option>${o.B.map((b, i) => `<option value="${i}" ${String(i) === st.rab ? "selected" : ""}>${esc(b.n)}</option>`).join("")}</select></label></div>` : "") +
      (it.length ? tabelBiaya(it) + `<table>${s ? `<tr class="jumlah"><td>Jumlah pekerjaan, dibulatkan</td><td>${rp(o.rab.kerja)}</td></tr><tr class="jumlah"><td>Persiapan, alat bantu, dan pembersihan</td><td>${rp(o.rab.siap)}</td></tr><tr class="total"><td>Total</td><td>${rp(o.rab.jml)}</td></tr>` : `<tr class="total"><td>Jumlah ${esc(B[0].n)}</td><td>${rp(j)}</td></tr>`}</table>` + (s ? `<p class="redup">Bila dikerjakan kontraktor dengan PPN 11%: ${rp(o.rab.jml * 1.11)}.</p>` : "") : `<p style="margin-top:14px">Tidak ada pekerjaan yang dihitung pada gedung ini.</p>`) +
      (l ? `<p class="catat" style="margin-top:12px">${l}</p>` : "") +
      `<p style="margin-top:14px"><button type="button" class="tombol kuat" id="cetakrab">Cetak laporan dan RAB</button></p>
      <details><summary>Dasar harga</summary><p>Upah dan sebagian besar bahan memakai Standar Harga Satuan Kabupaten Ngada 2025 (Perbup Ngada 33/2024), dinaikkan 10% untuk tahun 2026 dan pengiriman ke Mbay. Harga satuan sudah memuat biaya umum dan keuntungan 10%.</p><p>Harga sealant, aditif, mortar perbaikan beton, dan sewa perancah adalah taksiran. Cocokkan dengan harga toko di Mbay sebelum belanja.</p>
      <table><thead><tr><th>Pekerjaan</th><th>Upah</th><th>Bahan</th></tr></thead><tbody>${it.map(([k]) => `<tr><td>${esc(HS[k].u)}</td><td>${rp(HS[k].upah)}</td><td>${rp(HS[k].bahan)}</td></tr>`).join("")}</tbody></table></details>`;
  }
  function cara() {
    const b = st.o.B[st.b], g = {}, nm = st.all ? esc(st.o.nm) : esc(b.n); tampilD().forEach((d) => d.R && (g[d.R] = g[d.R] || []).push(d));
    const k = Object.keys(g).sort((x, y) => Math.min(...g[x].map((d) => URUT[d.t])) - Math.min(...g[y].map((d) => URUT[d.t])) || g[y].length - g[x].length);
    return k.length ? k.map((r) => `<section class="kartu"><h3>${esc(CARA[r][0])}</h3><ol class="langkah">${CARA[r][1].map((x) => `<li>${esc(x)}</li>`).join("")}</ol><p class="redup" style="margin-top:6px">Untuk kerusakan nomor:</p>${tampilB().map((q) => [q, g[r].filter((d) => q.D.includes(d))]).filter((q) => q[1].length).map(([q, D]) => (st.all ? `<p class="redup" style="margin-top:8px">${esc(q.n)}</p>` : "") + `<div class="nomor">${D.map((d) => `<button type="button" class="t-${d.t}" data-no="${d.no}" data-b="${indukD(d)}">${d.no}</button>`).join("")}</div>`).join("")}</section>`).join("") : `<p>Tidak ada kerusakan yang perlu diperbaiki pada ${nm}.</p>`;
  }
  let album = [];
  function foto() {
    const o = st.o, b = o.B[st.b], a = o.f.map((f) => ({ f, k: o.nm })), c = tampilB().flatMap((b) => b.D.flatMap((d) => d.f.map((f) => ({ f, b, k: b.n + ", kerusakan nomor " + d.no + ": " + d.j })))); album = [...a, ...c];
    const p = (x, n) => `<div class="banyak">${x.map((q, i) => `<button type="button" data-al="${i + n}" aria-label="${esc(q.k)}"><img loading="lazy" alt="" src="${kecil(q.f)}"></button>`).join("")}</div>`;
    return (a.length ? `<h3 style="margin-bottom:8px">Tampak lokasi</h3>${p(a, 0)}` : "") + tampilB().map((b) => { const q = c.filter((x) => x.b === b); return q.length ? `<h3 style="margin:18px 0 8px">Kerusakan ${esc(b.n)}</h3>${p(q, a.length + c.indexOf(q[0]))}` : ""; }).join("") || "<p>Belum ada foto untuk gedung ini.</p>";
  }

  $("#isi").onclick = (e) => {
    const q = (s) => e.target.closest(s); let x;
    if ((x = q("[data-no]"))) ke(st.o.B[+x.dataset.b].D.find((d) => d.no === +x.dataset.no));
    else if ((x = q("[data-ke]"))) { if (x.dataset.ke === "daftar") return ke(null); const a = terurut(); ke(a[(a.indexOf(st.d) + +x.dataset.ke + a.length) % a.length]); }
    else if ((x = q("[data-foto]"))) { album = st.d.f.map((f) => ({ f, k: "Kerusakan nomor " + st.d.no + ": " + st.d.j })); buka(+x.dataset.foto); }
    else if ((x = q("[data-al]"))) buka(+x.dataset.al);
    else if (q("#cetakrab")) cetak();
  };
  $("#isi").onchange = (e) => { if (e.target.id === "pilihrab") { st.rab = e.target.value; isi(); $("#pilihrab")?.focus(); } };

  /* ---------- foto besar ---------- */
  let ia = 0; const lampu = $("#lampu");
  function buka(i) { ia = (i + album.length) % album.length; const a = album[ia]; $("#l-img").src = a.url || besar(a.f); $("#l-img").alt = a.k; $("#l-ket").textContent = a.k + (album.length > 1 ? " (" + (ia + 1) + " dari " + album.length + ")" : ""); $("#l-prev").hidden = $("#l-next").hidden = album.length < 2; if (!lampu.open) lampu.showModal(); }
  $("#l-prev").onclick = () => buka(ia - 1); $("#l-next").onclick = () => buka(ia + 1); $("#l-tutup").onclick = () => lampu.close();
  lampu.onkeydown = (e) => { if (e.key === "ArrowLeft") buka(ia - 1); if (e.key === "ArrowRight") buka(ia + 1); };

  /* ---------- lapor kerusakan baru ---------- */
  const unik = (k) => [...new Set(L0.flatMap((o) => semua(o).map((d) => d[k])))].sort((a, b) => a.localeCompare(b, "id"));
  function mati() { if (tampil3d) { tampil3d.onTempat = null; tampil3d.tandai(null); } $("#petunjuk").textContent = ""; st.lapor = null; }
  function lapor() {
    const op = (a) => a.map((x) => `<option>${esc(x)}</option>`).join(""), M = bacaLap().filter((r) => r.lokasi === st.o.id);
    return `<h3>Laporkan kerusakan baru</h3><p class="redup">Laporan tersimpan di perangkat ini saja. Unduh berkasnya, lalu kirim ke pengelola data.</p>
      <form class="lap" id="flap"><p style="margin-top:12px"><button type="button" class="tombol" id="tunjuk">Tunjuk letak pada bangunan 3D</button> <span id="letak" class="redup">Letak belum dipilih</span></p>
      <div class="dua"><label>Bagian bangunan<select name="bagian" required>${op(unik("k"))}</select></label><label>Tingkat<select name="tingkat">${op(TK)}</select></label></div>
      <label>Jenis kerusakan<select name="jenis" required>${op(unik("j"))}</select></label>
      <div class="dua"><label>Panjang (m)<input name="panjang" type="number" min="0" step="0.01" inputmode="decimal"></label><label>Lebar (m)<input name="lebar" type="number" min="0" step="0.01" inputmode="decimal"></label></div>
      <label>Keterangan<textarea name="ket" rows="3"></textarea></label><label>Nama pelapor<input name="pelapor" autocomplete="name" required></label><label>Foto<br><input name="foto" type="file" accept="image/*"></label>
      <p class="salah" id="salah" role="alert"></p><div class="aksi"><button class="tombol kuat">Simpan laporan</button></div></form>` +
      (M.length ? `<h4>Laporan tersimpan</h4>${M.map((r) => `<div class="kartu"><b>${esc(r.jenis)}</b><p class="redup">${esc(r.gedung)}, ${esc(r.bagian)}, ${esc(r.tingkat)}. Dilaporkan ${esc(r.pelapor)}, ${tgl(r.waktu)}.</p>${r.ket ? `<p>${esc(r.ket)}</p>` : ""}<p style="margin-top:6px">${r.foto ? `<button type="button" class="tombol" data-lf="${r.id}">Lihat foto</button> ` : ""}<button type="button" class="tombol" data-hapus="${r.id}">Hapus</button></p></div>`).join("")}<p style="margin-top:12px"><button type="button" class="tombol" id="unduhlap">Unduh laporan</button></p>` : "");
  }
  function pasangLapor() {
    const f = $("#flap"); let gd = st.b; st.lapor = null;
    $("#tunjuk").onclick = () => { if (!tampil3d) return; $("#petunjuk").textContent = "Klik bagian bangunan yang rusak"; tampil3d.onTempat = (c, i) => { st.lapor = c; if (st.all) gd = i; $("#letak").textContent = "Letak sudah dipilih" + (st.all ? " pada " + st.o.B[gd].n : ""); $("#petunjuk").textContent = ""; tampil3d.onTempat = null; }; };
    f.onsubmit = async (e) => {
      e.preventDefault(); const v = new FormData(f), g = f.foto.files[0]; if (!st.lapor) { $("#salah").textContent = "Tunjuk dulu letak kerusakan pada bangunan 3D."; return; }
      try {
        const r = { id: Date.now().toString(36), lokasi: st.o.id, nama: st.o.nm, gedung: st.o.B[gd].n, letak: st.lapor, waktu: new Date().toISOString(), foto: g ? await kecilkan(g) : null };
        for (const k of ["bagian", "tingkat", "jenis", "panjang", "lebar", "ket", "pelapor"]) r[k] = v.get(k); simpanLap([...bacaLap(), r]); mati(); isi();
      } catch (x) { $("#salah").textContent = x.name === "QuotaExceededError" ? "Penyimpanan perangkat penuh. Unduh laporan lama, hapus, lalu simpan lagi." : "Foto tidak dapat dibaca. Pilih foto JPG atau PNG lain."; }
    };
    $("#isi").querySelectorAll("[data-hapus]").forEach((b) => (b.onclick = () => { if (b.dataset.ya) { simpanLap(bacaLap().filter((r) => r.id !== b.dataset.hapus)); isi(); } else { b.dataset.ya = 1; b.textContent = "Klik lagi untuk menghapus"; } }));
    $("#isi").querySelectorAll("[data-lf]").forEach((b) => (b.onclick = () => { const r = bacaLap().find((q) => q.id === b.dataset.lf); album = [{ url: r.foto, k: r.jenis }]; buka(0); }));
    if ($("#unduhlap")) $("#unduhlap").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(bacaLap().filter((r) => r.lokasi === st.o.id), null, 1)], { type: "application/json" })); a.download = "laporan-" + st.o.id + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  }
  const kecilkan = (g) => new Promise((ya, tidak) => { const i = new Image(), u = URL.createObjectURL(g); i.onload = () => { const s = Math.min(1, 1000 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = i.width * s; c.height = i.height * s; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ya(c.toDataURL("image/jpeg", 0.75)); }; i.onerror = () => { URL.revokeObjectURL(u); tidak(new Error("foto")); }; i.src = u; });

  /* ---------- cetak ---------- */
  function cetak() {
    const o = st.o;
    $("#cetak").innerHTML = `<h1>Laporan Kerusakan dan RAB Perbaikan</h1><p>${esc(o.nm)}, ${esc(o.ds)}. Kevikepan Mbay. Survei ${tgl(o.tg)}.</p>${o.ct ? `<p>${esc(o.ct)}</p>` : ""}` +
      o.B.filter((b) => b.D.length).map((b) => `<h2>${esc(b.n)}</h2><table><thead><tr><th>No. dan jenis kerusakan</th><th>Bagian</th><th>Tingkat</th><th>Ukuran</th><th>Biaya</th></tr></thead><tbody>${b.D.map((d) => `<tr><td>${d.no}. ${esc(d.j)}</td><td>${esc(d.k)}</td><td>${d.t}</td><td>${esc(ukuran(d))}</td><td>${biaya(d)}</td></tr>`).join("")}</tbody></table>`).join("") +
      `<h2>Rekap pekerjaan</h2>${tabelBiaya(gabung(o.B))}<table><tr class="jumlah"><td>Jumlah pekerjaan, dibulatkan</td><td>${rp(o.rab.kerja)}</td></tr><tr class="jumlah"><td>Persiapan, alat bantu, dan pembersihan</td><td>${rp(o.rab.siap)}</td></tr><tr class="total"><td>Total</td><td>${rp(o.rab.jml)}</td></tr></table><p>${luar(semua(o))}</p>`;
    window.print();
  }

  window.WEBGIS = { st, get v() { return tampil3d; }, get area() { return area; } };
  daftar(); rute();
})();
