/*
  ============================================================
  karte.js – die schematische Karte der Schlei
  ============================================================
  Die Karte ist kein Foto, sondern wird mit Zeichenbefehlen auf ein <canvas>
  (eine Zeichenfläche im Browser) gemalt. Website UND AR-Szene rufen dieselbe
  Funktion auf, deshalb zeigen beide genau dieselbe Karte.
  Die Umrisse sind vereinfacht und nicht maßstabsgetreu.

  SCHRITT 1  Kartenausschnitt festlegen und Koordinaten in Pixel umrechnen
  SCHRITT 2  Daten: Mittellinie der Schlei, Noor, Küste, Ortsnamen
  SCHRITT 3  Mittellinie glätten (weiche Kurven statt Ecken)
  SCHRITT 4  Zeichnen: Land, Ostsee, Schlei, Beschriftungen, Nummern, Titel, Nordpfeil
  SCHRITT 5  Funktionen für website.html und ar.js bereitstellen

  Canvas-Grundbefehle, die unten vorkommen:
  beginPath() neue Form beginnen · moveTo/lineTo Linie zu einem Punkt ·
  arc/ellipse Kreis/Ellipse · fill() Fläche füllen · stroke() Umriss zeichnen ·
  fillText() Text schreiben. Die Farbe davor setzt fillStyle bzw. strokeStyle.
*/
(function () {
  // ---------- SCHRITT 1: Kartenausschnitt ----------
  // Ausschnitt in Längen- und Breitengraden (Westen/Osten, Süden/Norden)
  const LON0 = 9.50, LON1 = 10.10, LAT0 = 54.465, LAT1 = 54.705;
  // In 54,6° Breite ist ein Längengrad nur ca. 0,58-mal so breit wie ein Breitengrad hoch.
  // Damit die Karte nicht verzerrt ist, fließt dieser Faktor ins Seitenverhältnis ein.
  const COSLAT = Math.cos(54.59 * Math.PI / 180);
  const SEITENVERHAELTNIS = ((LON1 - LON0) * COSLAT) / (LAT1 - LAT0); // Breite : Höhe

  // ---------- SCHRITT 2: Kartendaten ----------
  // Mittellinie der Schlei von Schleswig (Westen) bis Schleimünde (Osten): [Länge, Breite, halbe Breite in km] (vereinfacht)
  const SCHLEI = [
    [9.548, 54.517, 0.16], [9.570, 54.511, 0.30], [9.598, 54.505, 0.50],
    [9.632, 54.503, 0.32], [9.660, 54.503, 0.14], [9.688, 54.508, 0.80],
    [9.714, 54.517, 0.70], [9.732, 54.525, 0.13], [9.752, 54.541, 0.38],
    [9.776, 54.559, 0.42], [9.800, 54.576, 0.28], [9.818, 54.588, 0.12],
    [9.842, 54.601, 0.42], [9.872, 54.612, 0.46], [9.905, 54.621, 0.38],
    [9.938, 54.633, 0.28], [9.945, 54.648, 0.22], [9.947, 54.662, 0.14],
    [9.966, 54.672, 0.32], [9.992, 54.676, 0.42], [10.016, 54.674, 0.22],
    [10.040, 54.672, 0.14]
  ];
  // Haddebyer Noor bei Haithabu (Ellipse): Mitte, Radien in km
  const NOOR = { lon: 9.583, lat: 54.497, rx: 0.95, ry: 0.55 };
  // Küstenlinie der Ostsee (Land westlich davon)
  const KUESTE = [
    [10.064, 54.465], [10.058, 54.520], [10.050, 54.575], [10.040, 54.625],
    [10.038, 54.660], [10.040, 54.672], [10.033, 54.688], [10.012, 54.705]
  ];
  const ORTE = [
    { name: "Schleswig", lon: 9.556, lat: 54.522, dx: 0, dy: -1 },
    { name: "Kappeln", lon: 9.940, lat: 54.664, dx: -1, dy: 0 },
    { name: "Arnis", lon: 9.928, lat: 54.630, dx: -1, dy: 0 }
  ];

  // Umrechnung: geografische Koordinate -> Pixel auf der Zeichenfläche (W breit, H hoch).
  // Norden ist oben, deshalb wird die y-Achse umgedreht (LAT1 - lat).
  function proj(lon, lat, W, H) {
    return {
      x: ((lon - LON0) / (LON1 - LON0)) * W,
      y: ((LAT1 - lat) / (LAT1 - LAT0)) * H
    };
  }
  // Normierte Position (0..1) für die AR-Szene
  function normiert(lon, lat) {
    return { u: (lon - LON0) / (LON1 - LON0), v: (LAT1 - lat) / (LAT1 - LAT0) };
  }
  // Kilometer in Pixel (1 Breitengrad = ca. 111 km)
  function kmZuPx(km, H) { return (km / 111.0) / (LAT1 - LAT0) * H; }

  // ---------- SCHRITT 3: Glätten ----------
  // Catmull-Rom-Kurve: legt zwischen je zwei Punkten der Mittellinie weitere Punkte auf
  // einer weichen Kurve an, damit die Schlei nicht eckig aussieht.
  function glaetten(pts, schritte) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
      for (let s = 0; s < schritte; s++) {
        const t = s / schritte, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // ---------- SCHRITT 4: Zeichnen ----------
  // ctx = Zeichenwerkzeug des Canvas, W/H = Größe in Pixeln, punkte = Liste aus inhalte.js
  function zeichne(ctx, W, H, punkte) {
    const wasser = "#8ec3e6", wasserRand = "#5d93bf", land = "#e8ead6", landRand = "#cfd3b8";
    ctx.save();
    // Land
    ctx.fillStyle = land; ctx.fillRect(0, 0, W, H);
    // Leichte Geländestruktur
    ctx.globalAlpha = 0.35; ctx.fillStyle = "#d9e2c3";
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(W * (0.08 + 0.1 * i), H * (0.25 + 0.5 * ((i * 37) % 10) / 10), W * 0.09, H * 0.06, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ostsee
    ctx.beginPath();
    let k = proj(KUESTE[0][0], KUESTE[0][1], W, H); ctx.moveTo(k.x, k.y);
    for (const p of KUESTE) { k = proj(p[0], p[1], W, H); ctx.lineTo(k.x, k.y); }
    ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.closePath();
    ctx.fillStyle = wasser; ctx.fill();
    ctx.strokeStyle = wasserRand; ctx.lineWidth = Math.max(2, W / 600); ctx.stroke();

    // Schlei als Fläche: Für jeden Punkt der Mittellinie wird links und rechts im Abstand
    // der halben Breite ein Randpunkt gesetzt. Beide Ränder zusammen ergeben die Wasserfläche.
    const linie = glaetten(SCHLEI, 10).map(p => {
      const q = proj(p[0], p[1], W, H); return { x: q.x, y: q.y, r: kmZuPx(p[2], H) };
    });
    const links = [], rechts = [];
    for (let i = 0; i < linie.length; i++) {
      const a = linie[Math.max(i - 1, 0)], b = linie[Math.min(i + 1, linie.length - 1)];
      let nx = -(b.y - a.y), ny = b.x - a.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const r = Math.max(linie[i].r, W / 260);
      links.push([linie[i].x + nx * r, linie[i].y + ny * r]);
      rechts.push([linie[i].x - nx * r, linie[i].y - ny * r]);
    }
    ctx.beginPath();
    ctx.moveTo(links[0][0], links[0][1]);
    for (const p of links) ctx.lineTo(p[0], p[1]);
    for (let i = rechts.length - 1; i >= 0; i--) ctx.lineTo(rechts[i][0], rechts[i][1]);
    ctx.closePath();
    // Noor
    const n = proj(NOOR.lon, NOOR.lat, W, H);
    ctx.moveTo(n.x + kmZuPx(NOOR.rx, H), n.y);
    ctx.ellipse(n.x, n.y, kmZuPx(NOOR.rx, H), kmZuPx(NOOR.ry, H), -0.2, 0, Math.PI * 2);
    ctx.fillStyle = wasser; ctx.fill("nonzero");
    ctx.strokeStyle = wasserRand; ctx.lineWidth = Math.max(1.5, W / 800); ctx.stroke();
    // Verbindung Noor - Schlei
    const v1 = proj(9.588, 54.501, W, H), v2 = proj(9.592, 54.505, W, H);
    ctx.lineCap = "round"; ctx.strokeStyle = wasser; ctx.lineWidth = kmZuPx(0.35, H);
    ctx.beginPath(); ctx.moveTo(v1.x, v1.y); ctx.lineTo(v2.x, v2.y); ctx.stroke();

    const fs = W / 42; // Grundschriftgröße
    function beschriftung(text, x, y, gr, farbe, kursiv, ausrichtung) {
      ctx.font = (kursiv ? "italic " : "") + "600 " + Math.round(gr) + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
      ctx.textAlign = ausrichtung || "center"; ctx.textBaseline = "middle";
      ctx.lineJoin = "round"; ctx.lineWidth = gr / 4; ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.strokeText(text, x, y); ctx.fillStyle = farbe; ctx.fillText(text, x, y);
    }

    // Wasserbeschriftungen
    const os = proj(10.075, 54.585, W, H); beschriftung("Ostsee", os.x, os.y, fs * 1.15, "#2f6694", true);
    const sl = proj(9.79, 54.548, W, H); beschriftung("Schlei", sl.x - fs * 1.6, sl.y + fs * 0.4, fs * 1.05, "#2f6694", true);

    // Orte
    for (const o of ORTE) {
      const p = proj(o.lon, o.lat, W, H);
      ctx.beginPath(); ctx.arc(p.x, p.y, fs * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = "#3b3b3b"; ctx.fill();
      const ax = o.dx < 0 ? "right" : (o.dx > 0 ? "left" : "center");
      beschriftung(o.name, p.x + o.dx * fs * 0.5, p.y + o.dy * fs * 0.85, fs * 0.9, "#2b2b2b", false, ax);
    }

    // Nummern der Infopunkte: oranger Kreis mit weißer Zahl an der Stelle ort aus inhalte.js
    const rB = fs * 0.85;
    for (const pt of (punkte || [])) {
      const p = proj(pt.ort.lon, pt.ort.lat, W, H);
      ctx.beginPath(); ctx.arc(p.x, p.y, rB, 0, Math.PI * 2);
      ctx.fillStyle = "#b8410e"; ctx.fill();
      ctx.lineWidth = rB * 0.22; ctx.strokeStyle = "#ffffff"; ctx.stroke();
      ctx.font = "700 " + Math.round(rB * 1.15) + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(pt.nr), p.x, p.y + rB * 0.05);
    }

    // Titelfeld
    const pad = fs * 0.7;
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    const bw = fs * 13.2, bh = fs * 2.6;
    rundRechteck(ctx, pad, pad, bw, bh, fs * 0.4); ctx.fill();
    ctx.fillStyle = "#1f2a33"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.font = "700 " + Math.round(fs * 1.2) + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("Die Schlei", pad * 1.6, pad + fs * 1.35);
    ctx.font = "400 " + Math.round(fs * 0.62) + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    ctx.fillStyle = "#4a555e";
    ctx.fillText("Schematische Darstellung, nicht maßstabsgetreu", pad * 1.6, pad + fs * 2.2);

    // Nordpfeil
    const nx = W - fs * 2.2, ny = fs * 1.9;
    ctx.fillStyle = "#1f2a33";
    ctx.beginPath(); ctx.moveTo(nx, ny - fs * 0.9); ctx.lineTo(nx + fs * 0.45, ny + fs * 0.5); ctx.lineTo(nx, ny + fs * 0.2); ctx.lineTo(nx - fs * 0.45, ny + fs * 0.5); ctx.closePath(); ctx.fill();
    beschriftung("N", nx, ny + fs * 1.15, fs * 0.8, "#1f2a33", false);

    // Rahmen
    ctx.strokeStyle = landRand; ctx.lineWidth = Math.max(2, W / 500); ctx.strokeRect(0, 0, W, H);
    ctx.restore();
  }

  function rundRechteck(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  // ---------- SCHRITT 5: Bereitstellen ----------
  // Über window.SchleiKarte können website.html und ar.js die Funktionen aufrufen.
  window.SchleiKarte = { zeichne, normiert, SEITENVERHAELTNIS, rundRechteck };
})();
