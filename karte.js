/*
  ============================================================
  karte.js – die Karte der Schlei (Kartengrundlage: OpenStreetMap)
  ============================================================
  Seit dem 14.12.2026 ist die Karte ein Ausschnitt aus OpenStreetMap
  (Standard-Kartenstil, Zoomstufe 12), gespeichert als bilder/karte.jpg.
  Das Bild ist ein eigener Bildschirmausschnitt von openstreetmap.org
  vom 14.12.2026; seine Ränder wurden durch Abgleich mit einer
  georeferenzierten OSM-Kachel-Montage auf den Pixel genau bestimmt.
  Darauf werden die Nummern 1–6, ein Titel, ein Nordpfeil und der
  Pflichthinweis "© OpenStreetMap-Mitwirkende" gezeichnet.
  Website UND AR-Szene rufen dieselbe Funktion auf, deshalb zeigen beide
  genau dieselbe Karte.

  SCHRITT 1  Kartenausschnitt: welche Längen- und Breitengrade das Bild zeigt
  SCHRITT 2  Umrechnung Koordinate -> Pixel (Mercator-Projektion wie bei OpenStreetMap)
  SCHRITT 3  Kartenbild laden
  SCHRITT 4  Zeichnen: Kartenbild, Nummern, Titel, Nordpfeil, OSM-Hinweis
  SCHRITT 5  Funktionen für website.html und ar.js bereitstellen

  Canvas-Grundbefehle, die unten vorkommen:
  drawImage() Bild malen · beginPath() neue Form · arc() Kreis · fill() Fläche füllen ·
  stroke() Umriss zeichnen · fillText() Text schreiben. Die Farbe davor setzt fillStyle bzw. strokeStyle.
*/
(function () {
  // ---------- SCHRITT 1: Kartenausschnitt ----------
  // Diese Werte gehören zum Bild bilder/karte.jpg (1630 x 1132 Pixel).
  // Wird das Bild ersetzt, müssen auch diese Werte neu bestimmt werden.
  const KARTEN_BILD = "bilder/karte.jpg";
  const LON0 = 9.504120, LON1 = 10.063736;   // Westrand, Ostrand (Längengrad)
  const LAT_N = 54.705060, LAT_S = 54.479887; // Nordrand, Südrand (Breitengrad)
  const SEITENVERHAELTNIS = 1630 / 1132;      // Breite : Höhe des Bildes

  // ---------- SCHRITT 2: Umrechnung ----------
  // OpenStreetMap verwendet die Mercator-Projektion. Nach Osten wächst x gleichmäßig,
  // nach Norden wird der Abstand zwischen den Breitengraden etwas größer; das erledigt mercY.
  function mercY(lat) { const r = lat * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + r / 2)); }
  // Normierte Position (0..1) auf der Karte: u von links nach rechts, v von oben nach unten.
  // Wird auch von der AR-Szene für die Stecknadeln benutzt.
  function normiert(lon, lat) {
    return {
      u: (lon - LON0) / (LON1 - LON0),
      v: (mercY(LAT_N) - mercY(lat)) / (mercY(LAT_N) - mercY(LAT_S))
    };
  }
  function proj(lon, lat, W, H) { const n = normiert(lon, lat); return { x: n.u * W, y: n.v * H }; }

  // ---------- SCHRITT 3: Kartenbild laden ----------
  // Bilder laden im Browser im Hintergrund. laden() liefert ein "Versprechen" (Promise),
  // das erfüllt ist, sobald das Bild da ist. Erst danach wird gezeichnet.
  let kartenBild = null;
  const ladeVersprechen = new Promise(res => {
    const i = new Image();
    i.onload = () => { kartenBild = i; res(i); };
    i.onerror = () => res(null);     // fehlt die Datei, zeigt die Karte einen Hinweis
    i.src = KARTEN_BILD;
  });
  function laden() { return ladeVersprechen; }

  // ---------- SCHRITT 4: Zeichnen ----------
  // ctx = Zeichenwerkzeug des Canvas, W/H = Größe in Pixeln, punkte = Liste aus inhalte.js
  function zeichne(ctx, W, H, punkte) {
    ctx.save();
    const fs = W / 42; // Grundschriftgröße
    const SCHRIFT = "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

    // Kartenbild (oder grauer Hinweis, falls bilder/karte.jpg fehlt)
    if (kartenBild) {
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(kartenBild, 0, 0, W, H);
    } else {
      ctx.fillStyle = "#dfe3d6"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#4a555e"; ctx.font = "600 " + Math.round(fs) + SCHRIFT;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Kartenbild fehlt: bilder/karte.jpg hochladen", W / 2, H / 2);
    }

    // Nummern der Infopunkte: oranger Kreis mit weißer Zahl an der Stelle ort aus inhalte.js
    const rB = fs * 0.85;
    for (const pt of (punkte || [])) {
      const p = proj(pt.ort.lon, pt.ort.lat, W, H);
      ctx.beginPath(); ctx.arc(p.x, p.y, rB, 0, Math.PI * 2);
      ctx.fillStyle = "#b8410e"; ctx.fill();
      ctx.lineWidth = rB * 0.22; ctx.strokeStyle = "#ffffff"; ctx.stroke();
      ctx.font = "700 " + Math.round(rB * 1.15) + SCHRIFT;
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(pt.nr), p.x, p.y + rB * 0.05);
    }

    // Titelfeld: Das weiße Kästchen richtet sich nach der Textlänge, damit nichts übersteht
    const pad = fs * 0.7, TITEL_K = "Die Schlei";
    const fTitel = "700 " + Math.round(fs * 1.2) + SCHRIFT;
    ctx.font = fTitel;
    const bw = ctx.measureText(TITEL_K).width + pad * 1.8, bh = fs * 1.9;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    rundRechteck(ctx, pad, pad, bw, bh, fs * 0.4); ctx.fill();
    ctx.fillStyle = "#1f2a33"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(TITEL_K, pad * 1.9, pad + bh / 2);

    // Nordpfeil auf weißem Grund, rechts neben dem Titel (oben rechts liegt Punkt 6)
    const nx = pad + bw + pad * 0.6 + fs * 0.9, ny = pad + fs * 1.4;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    rundRechteck(ctx, nx - fs * 0.9, ny - fs * 1.4, fs * 1.8, fs * 3.1, fs * 0.4); ctx.fill();
    ctx.fillStyle = "#1f2a33";
    ctx.beginPath(); ctx.moveTo(nx, ny - fs * 0.9); ctx.lineTo(nx + fs * 0.45, ny + fs * 0.5); ctx.lineTo(nx, ny + fs * 0.2); ctx.lineTo(nx - fs * 0.45, ny + fs * 0.5); ctx.closePath(); ctx.fill();
    ctx.font = "600 " + Math.round(fs * 0.8) + SCHRIFT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("N", nx, ny + fs * 1.15);

    // Pflichthinweis von OpenStreetMap, unten rechts (wie auf openstreetmap.org)
    const HINWEIS = "© OpenStreetMap-Mitwirkende";
    ctx.font = "400 " + Math.round(fs * 0.55) + SCHRIFT;
    const hw = ctx.measureText(HINWEIS).width + fs * 0.6, hh = fs * 0.95;
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(W - hw, H - hh, hw, hh);
    ctx.fillStyle = "#1f2a33"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.fillText(HINWEIS, W - fs * 0.3, H - hh / 2);

    // Rahmen
    ctx.strokeStyle = "#cfd3b8"; ctx.lineWidth = Math.max(2, W / 500); ctx.strokeRect(0, 0, W, H);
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
  window.SchleiKarte = { zeichne, normiert, laden, SEITENVERHAELTNIS, rundRechteck };
})();
