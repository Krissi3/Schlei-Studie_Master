(function () {
  "use strict";

  // ---------- SCHRITT 0: Einstellungen (nach dem Pretest anpassbar) ----------
  // Alle Maße in Metern. Nach einer Änderung die Datei neu hochladen und die Seite in der Brille neu laden.
  const CFG = {
    kartenBreite: 0.70,       // Meter
    tafelBreite: 0.36,        // Meter
    radius: 0.75,             // Abstand der Tafeln vom Standpunkt der Teilnehmenden (Meter)
    spaltenWinkel: 32,        // Grad zwischen den drei Spalten
    betrachterAbstand: 0.45,  // Abstand Standpunkt -> Kartenmitte (Meter)
    untenAbstand: 0.12,       // Unterkante der unteren Tafelreihe über dem Tisch (Meter)
    zeilenAbstand: 0.05,      // Lücke zwischen den Reihen (Meter)
    tischUnterAugen: 0.85,    // nur für die automatische Erstplatzierung (Meter)
    stecknadeln: true,        // kleine Nummern-Stecknadeln über den Punkten
    schaerfe: 1.4,            // Renderauflösung: 1 = Standard der Brille, höher = schärfer, aber mehr Rechenlast.
                              // Ruckelt das Bild, wieder auf 1.2 oder 1 senken.
    betrachtungszeitSekunden: 300  // 300 Sekunden = 5 Minuten. Steht auch in website.html – bei einer Änderung beide anpassen.
  };

  // Betrachtungszeit (seit 16.12.2026): Erst die Karte mit der Seitentaste (Grip) platzieren. Dann erscheint
  // der Knopf "Start"; ein Druck auf den Abzug (Trigger) zeigt Karte und Tafeln und startet die Zeit.
  // Vorher sind keine Inhalte zu sehen. Nach Ablauf wird die Ansicht schwarz.
  // Zum Testen: ar.html?sekunden=20 läuft nur 20 Sekunden.
  const testSekunden = Number(new URLSearchParams(location.search).get("sekunden"));
  const DAUER_MS = (testSekunden > 0 ? testSekunden : CFG.betrachtungszeitSekunden) * 1000;
  let startZeit = null, abgelaufen = false, arVerfuegbar = false;

  // Verweise auf die Inhalte (inhalte.js) und auf die Elemente der Seite ar.html
  const daten = window.SCHLEI;
  const statusEl = document.getElementById("status");
  const startBtn = document.getElementById("start");
  const vorschauBtn = document.getElementById("schliessen");
  const panel = document.getElementById("panel");
  const hinweis = document.getElementById("hinweis");
  const canvas = document.getElementById("vorschau");

  // ---------- SCHRITT 1: Matrizen ----------
  // Eine 4×4-Matrix beschreibt, wo und wie ein Objekt im Raum steht.
  // trans = verschieben, rotX/rotY = drehen, scale = vergrößern, mul = zwei Schritte kombinieren,
  // persp = Kamera-Perspektive, lookAt = Blickrichtung der Vorschau-Kamera, punkt = Punkt umrechnen.
  // Gespeichert wird spaltenweise, so wie WebGL es erwartet.
  const M = {
    ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
      return o;
    },
    trans(x, y, z) { const m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    scale(x, y, z) { const m = M.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
    rotY(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    rotX(a) { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    persp(fovy, asp, n, f) {
      const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
      m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = (2 * f * n) / (n - f); return m;
    },
    lookAt(e, z0, up) {
      let zx = e[0] - z0[0], zy = e[1] - z0[1], zz = e[2] - z0[2];
      let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
      let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
      l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      const m = M.ident();
      m[0] = xx; m[4] = xy; m[8] = xz; m[1] = yx; m[5] = yy; m[9] = yz; m[2] = zx; m[6] = zy; m[10] = zz;
      m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
      m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
      m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
      return m;
    },
    punkt(m, v) {
      return [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
              m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
              m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];
    }
  };

  // ---------- SCHRITT 2: WebGL vorbereiten ----------
  // getContext("webgl2") holt die Grafikschnittstelle; xrCompatible erlaubt die Nutzung in WebXR,
  // alpha: true lässt durchsichtige Stellen zu, damit dort das Kamerabild der Brille zu sehen ist.
  const gl = canvas.getContext("webgl2", { xrCompatible: true, alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) { statusEl.textContent = "WebGL 2 wird von diesem Browser nicht unterstützt."; return; }

  // Ein Shader ist ein Mini-Programm, das auf der Grafikkarte läuft.
  // Vertex-Shader: rechnet die Ecken eines Objekts in Bildschirmpositionen um (mit der Matrix uMVP).
  // Fragment-Shader: bestimmt die Farbe jedes Bildpunkts (aus der Textur oder einer festen Farbe).
  function shader(typ, quelle) {
    const s = gl.createShader(typ); gl.shaderSource(s, quelle); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER,
    "#version 300 es\nin vec3 aPos; in vec2 aUV; uniform mat4 uMVP; out vec2 vUV;\n" +
    "void main(){ vUV = aUV; gl_Position = uMVP * vec4(aPos, 1.0); }"));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER,
    "#version 300 es\nprecision highp float; in vec2 vUV; uniform sampler2D uTex; uniform vec4 uFarbe; uniform int uMitTex; out vec4 o;\n" +
    "void main(){ vec4 c = (uMitTex == 1) ? texture(uTex, vUV) : uFarbe; if (c.a < 0.02) discard; o = c; }"));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  const loc = {
    pos: gl.getAttribLocation(prog, "aPos"), uv: gl.getAttribLocation(prog, "aUV"),
    mvp: gl.getUniformLocation(prog, "uMVP"), tex: gl.getUniformLocation(prog, "uTex"),
    farbe: gl.getUniformLocation(prog, "uFarbe"), mitTex: gl.getUniformLocation(prog, "uMitTex")
  };
  // Grundform: ein Rechteck aus zwei Dreiecken (4 Ecken mit Position x,y,z und Bildkoordinate u,v).
  // Karte, Tafeln, Nummern und Stecknadeln sind alle dieses Rechteck, nur verschieden groß und gedreht.
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -0.5, -0.5, 0, 0, 1,   0.5, -0.5, 0, 1, 1,   0.5, 0.5, 0, 1, 0,   -0.5, 0.5, 0, 0, 0
  ]), gl.STATIC_DRAW);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(loc.uv); gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 20, 12);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");

  // ---------- SCHRITT 3: Texturen ----------
  // Übergibt ein Bild (Canvas oder Foto) an die Grafikkarte. Mipmaps und anisotrope Filterung
  // sorgen dafür, dass Text auch schräg und aus der Entfernung scharf bleibt.
  function textur(quelle) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, quelle);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }

  // ---------- SCHRITT 4: Inhalte als 2D-Bilder malen ----------
  // Jede Tafel wird erst wie ein Plakat auf ein unsichtbares Canvas gemalt (Bild, Nummer, Titel,
  // Text, Bildnachweis) und dann in Schritt 3 als Textur auf ein Rechteck im Raum gelegt.
  // Maße in Pixeln: TB = Breite der Tafel, RAND = Innenabstand, *_PX = Schriftgrößen.
  const SCHRIFT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  // Zerlegt einen Text in Zeilen, die in die angegebene Breite passen
  function umbrechen(ctx, text, breite) {
    const woerter = text.split(/\s+/), zeilen = []; let z = "";
    for (const w of woerter) {
      const test = z ? z + " " + w : w;
      if (ctx.measureText(test).width > breite && z) { zeilen.push(z); z = w; } else z = test;
    }
    if (z) zeilen.push(z);
    return zeilen;
  }
  const TB = 1024, RAND = 44, INNEN = TB - 2 * RAND;
  const BILD_H = Math.round(INNEN * 2 / 3); // Bildformat 3:2 wie auf der Website (seit 14.12.2026, vorher 2:1)
  const TITEL_PX = 46, TITEL_LH = 56, TEXT_PX = 40, TEXT_LH = 56, NACHWEIS_PX = 20;

  // Berechnet vorab, wie hoch eine Tafel wird (damit alle sechs Tafeln gleich hoch sind)
  function tafelLayout(ctx, p) {
    let y = RAND + BILD_H;
    // Bildnachweis: wird bei Bedarf auf mehrere Zeilen umgebrochen (26 Pixel pro Zeile)
    ctx.font = "400 " + NACHWEIS_PX + "px " + SCHRIFT;
    const nachweisZeilen = p.bildnachweis ? umbrechen(ctx, p.bildnachweis, INNEN) : [];
    if (nachweisZeilen.length) y += nachweisZeilen.length * 26 + 8;
    y += 34;
    ctx.font = "700 " + TITEL_PX + "px " + SCHRIFT;
    const titelZeilen = umbrechen(ctx, p.titel, INNEN - 92);
    y += Math.max(72, titelZeilen.length * TITEL_LH) + 18;
    ctx.font = "400 " + TEXT_PX + "px " + SCHRIFT;
    const textZeilen = umbrechen(ctx, p.text, INNEN);
    y += textZeilen.length * TEXT_LH + RAND;
    return { hoehe: y, titelZeilen, textZeilen, nachweisZeilen };
  }

  // Malt eine komplette Tafel: weißer Hintergrund, Foto (auf 3:2 zugeschnitten), Nummer, Titel, Text
  function zeichneTafel(p, bild, H) {
    const c = document.createElement("canvas"); c.width = TB; c.height = H;
    const ctx = c.getContext("2d");
    const L = tafelLayout(ctx, p);
    ctx.fillStyle = "#ffffff"; SchleiKarte.rundRechteck(ctx, 2, 2, TB - 4, H - 4, 40); ctx.fill();
    ctx.strokeStyle = "#cfd3c2"; ctx.lineWidth = 4; ctx.stroke();
    // Bild (zugeschnitten auf 3:2)
    ctx.save(); SchleiKarte.rundRechteck(ctx, RAND, RAND, INNEN, BILD_H, 22); ctx.clip();
    if (bild) {
      const s = Math.max(INNEN / bild.naturalWidth, BILD_H / bild.naturalHeight);
      const w = bild.naturalWidth * s, h = bild.naturalHeight * s;
      ctx.drawImage(bild, RAND + (INNEN - w) / 2, RAND + (BILD_H - h) / 2, w, h);
    } else {
      ctx.fillStyle = "#dfe3d6"; ctx.fillRect(RAND, RAND, INNEN, BILD_H);
      ctx.fillStyle = "#6b7480"; ctx.font = "500 34px " + SCHRIFT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Bild " + p.nr + " fehlt (" + p.bild + ")", TB / 2, RAND + BILD_H / 2);
    }
    ctx.restore();
    let y = RAND + BILD_H;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    if (L.nachweisZeilen.length) {
      ctx.fillStyle = "#8a929a"; ctx.font = "400 " + NACHWEIS_PX + "px " + SCHRIFT;
      L.nachweisZeilen.forEach((z, k) => ctx.fillText(z, RAND, y + 28 + k * 26));
      y += L.nachweisZeilen.length * 26 + 8;
    }
    y += 34;
    // Nummer
    const r = 34, cx = RAND + r, cy = y + r;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#b8410e"; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.font = "700 40px " + SCHRIFT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(p.nr), cx, cy + 2);
    // Titel
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = "#1f2a33";
    ctx.font = "700 " + TITEL_PX + "px " + SCHRIFT;
    const tz = L.titelZeilen.length;
    let ty = tz === 1 ? cy + TITEL_PX * 0.36 : y + TITEL_PX;
    for (const z of L.titelZeilen) { ctx.fillText(z, RAND + 2 * r + 22, ty); ty += TITEL_LH; }
    y += Math.max(72, tz * TITEL_LH) + 18;
    // Text
    ctx.fillStyle = "#26323b"; ctx.font = "400 " + TEXT_PX + "px " + SCHRIFT;
    y += TEXT_PX;
    for (const z of L.textZeilen) { ctx.fillText(z, RAND, y); y += TEXT_LH; }
    return c;
  }

  // Runde Nummer für die Stecknadeln über der Karte
  function zeichneNummer(nr) {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const ctx = c.getContext("2d");
    ctx.beginPath(); ctx.arc(128, 128, 112, 0, Math.PI * 2); ctx.fillStyle = "#b8410e"; ctx.fill();
    ctx.lineWidth = 18; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.font = "700 140px " + SCHRIFT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(nr), 128, 136);
    return c;
  }

  // Hinweisschild "Karte platzieren", nur sichtbar bis zur ersten Platzierung mit dem Controller
  function zeichneHinweis() {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 260;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(20,26,31,0.88)"; SchleiKarte.rundRechteck(ctx, 2, 2, 1020, 256, 36); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 44px " + SCHRIFT; ctx.fillText("Karte platzieren", 512, 70);
    ctx.font = "400 34px " + SCHRIFT;
    ctx.fillText("Rechten Controller auf die Tischmitte halten", 512, 140);
    ctx.fillText("und die Seitentaste (Grip) drücken.", 512, 190);
    return c;
  }

  // Knopf "Start" für die AR-Szene (erscheint nach dem Platzieren der Karte)
  function zeichneStartKnopf() {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 300;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#b8410e"; SchleiKarte.rundRechteck(ctx, 2, 2, 1020, 296, 48); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 120px " + SCHRIFT; ctx.fillText("Start", 512, 125);
    ctx.font = "400 40px " + SCHRIFT; ctx.fillText("Abzug (Trigger) drücken", 512, 235);
    return c;
  }

  // Färbt die Zeichenfläche der 2D-Seite schwarz (vor dem Start in der Brille und nach Ablauf der Zeit)
  function schwarzerHintergrund() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  // Lädt ein Foto; fehlt die Datei, kommt null zurück und die Tafel zeigt einen Platzhalter
  function ladeBild(src) {
    return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  }

  // ---------- SCHRITT 5: Szene anordnen ----------
  // mPlatz = Lage der Kartenmitte im Raum (wird durch den Controller gesetzt).
  // Alles andere (Tafeln, Nadeln) wird relativ zur Kartenmitte angeordnet und wandert mit.
  let tex = null, kartenH = 0, tafelH = 0, tafelPos = [], markerLokal = [];
  let mPlatz = M.trans(0, 0.75, 0), platziert = false, vomNutzerPlatziert = false;
  const PIN_H = 0.07, PIN_D = 0.034;

  // Tafeln auf einem Bogen um die Teilnehmenden: drei Spalten (links, Mitte, rechts im Winkel
  // spaltenWinkel), zwei Reihen (1–3 oben, 4–6 unten). Jede Tafel wird zur Person hin gedreht.
  // Die Stecknadeln bekommen ihre Lage aus ort in inhalte.js, umgerechnet auf die Kartengröße.
  function berechneLayout() {
    const V = [0, 0, CFG.betrachterAbstand];
    const winkel = [-CFG.spaltenWinkel, 0, CFG.spaltenWinkel].map(w => w * Math.PI / 180);
    tafelPos = daten.punkte.map((p, i) => {
      const reihe = i < 3 ? 0 : 1, spalte = i % 3, th = winkel[spalte];
      const x = V[0] + CFG.radius * Math.sin(th);
      const z = V[2] - CFG.radius * Math.cos(th);
      const yUnten = CFG.untenAbstand + tafelH / 2;
      const y = reihe === 1 ? yUnten : yUnten + tafelH + CFG.zeilenAbstand;
      return { x, y, z, yaw: Math.atan2(V[0] - x, V[2] - z) };
    });
    markerLokal = daten.punkte.map(p => {
      const n = SchleiKarte.normiert(p.ort.lon, p.ort.lat);
      return [(n.u - 0.5) * CFG.kartenBreite, 0, (n.v - 0.5) * kartenH];
    });
  }

  // Setzt die Kartenmitte auf Punkt O und dreht die Szene so, dass sie in Richtung f zeigt
  function platziere(O, f) {
    const l = Math.hypot(f[0], f[2]) || 1;
    const yaw = Math.atan2(-f[0] / l, -f[2] / l);
    mPlatz = M.mul(M.trans(O[0], O[1], O[2]), M.rotY(yaw));
    platziert = true;
  }

  // Zeichnet das Grund-Rechteck mit einer Matrix und entweder einer Textur oder einer Farbe
  function quad(mvp, t, farbe) {
    gl.uniformMatrix4fv(loc.mvp, false, mvp);
    if (t) { gl.uniform1i(loc.mitTex, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc.tex, 0); }
    else { gl.uniform1i(loc.mitTex, 0); gl.uniform4fv(loc.farbe, farbe); }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  // ---------- SCHRITT 6: Szene zeichnen ----------
  // view/proj = Lage und Optik des Auges (kommen von der Brille oder der Vorschau-Kamera).
  // Reihenfolge: (Tisch nur in der Vorschau) -> Karte flach -> Stecknadeln -> Tafeln -> Hinweis.
  function zeichneSzene(view, proj, kopf, mitTisch) {
    gl.useProgram(prog); gl.bindVertexArray(vao);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    const VP = M.mul(proj, view);
    const flach = M.rotX(-Math.PI / 2);
    if (mitTisch) {
      const mt = M.mul(mPlatz, M.mul(M.trans(0, -0.003, 0), M.mul(flach, M.scale(1.6, 1.0, 1))));
      quad(M.mul(VP, mt), null, [0.42, 0.31, 0.22, 1]);
    }
    // In der Brille erscheinen Karte und Tafeln erst nach dem Druck auf "Start" (= Beginn der Betrachtungszeit)
    const inhaltZeigen = !xrSitzung || startZeit !== null;
    if (inhaltZeigen) {
      // Karte
      const mk = M.mul(mPlatz, M.mul(M.trans(0, 0.002, 0), M.mul(flach, M.scale(CFG.kartenBreite, kartenH, 1))));
      quad(M.mul(VP, mk), tex.karte);
      // Stecknadeln
      if (CFG.stecknadeln) {
        markerLokal.forEach((m, i) => {
          const w = M.punkt(mPlatz, m);
          const yaw = Math.atan2(kopf[0] - w[0], kopf[2] - w[2]);
          const stiel = M.mul(M.trans(w[0], w[1] + PIN_H / 2, w[2]), M.mul(M.rotY(yaw), M.scale(0.004, PIN_H, 1)));
          quad(M.mul(VP, stiel), null, [0.95, 0.95, 0.95, 1]);
          const kopfM = M.mul(M.trans(w[0], w[1] + PIN_H + PIN_D / 2, w[2]), M.mul(M.rotY(yaw), M.scale(PIN_D, PIN_D, 1)));
          quad(M.mul(VP, kopfM), tex.nummern[i]);
        });
      }
      // Infotafeln
      tafelPos.forEach((t, i) => {
        const m = M.mul(mPlatz, M.mul(M.trans(t.x, t.y, t.z), M.mul(M.rotY(t.yaw), M.scale(CFG.tafelBreite, tafelH, 1))));
        quad(M.mul(VP, m), tex.tafeln[i]);
      });
    }
    // Platzierungshinweis
    if (!vomNutzerPlatziert && tex.hinweis && xrSitzung) {
      const m = M.mul(mPlatz, M.mul(M.trans(0, 0.22, 0.05), M.scale(0.42, 0.42 * 260 / 1024, 1)));
      quad(M.mul(VP, m), tex.hinweis);
    }
    // Knopf "Start": nach dem Platzieren, bis die Betrachtung beginnt (an derselben Stelle wie der Hinweis)
    if (vomNutzerPlatziert && startZeit === null && tex.startKnopf && xrSitzung) {
      const m = M.mul(mPlatz, M.mul(M.trans(0, 0.22, 0.05), M.scale(0.30, 0.30 * 300 / 1024, 1)));
      quad(M.mul(VP, m), tex.startKnopf);
    }
  }

  // ---------- SCHRITT 7: Vorschau am PC ----------
  // Ohne Brille wird dieselbe Szene mit einer virtuellen Kamera gezeigt.
  // Maus ziehen = umsehen (yaw/pitch), Mausrad = vor und zurück.
  let vorschauAktiv = true, auge = [0, 1.62, 0.95], yaw = 0, pitch = -0.38;
  function vorschauGroesse() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr); canvas.height = Math.round(window.innerHeight * dpr);
  }
  function vorschauFrame() {
    if (!vorschauAktiv) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.11, 0.13, 0.15, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const view = M.lookAt(auge, [auge[0] + d[0], auge[1] + d[1], auge[2] + d[2]], [0, 1, 0]);
    const proj = M.persp(60 * Math.PI / 180, canvas.width / canvas.height, 0.03, 30);
    zeichneSzene(view, proj, auge, true);
    requestAnimationFrame(vorschauFrame);
  }
  let ziehen = null;
  canvas.addEventListener("pointerdown", e => { ziehen = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!ziehen) return;
    yaw -= (e.clientX - ziehen[0]) * 0.004; pitch -= (e.clientY - ziehen[1]) * 0.004;
    pitch = Math.max(-1.4, Math.min(1.4, pitch)); ziehen = [e.clientX, e.clientY];
  });
  canvas.addEventListener("pointerup", () => { ziehen = null; });
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const s = -Math.sign(e.deltaY) * 0.08;
    const d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    auge = [auge[0] + d[0] * s, auge[1] + d[1] * s, auge[2] + d[2] * s];
  }, { passive: false });
  window.addEventListener("resize", vorschauGroesse);

  // ---------- SCHRITT 8: WebXR ----------
  // Die AR-Sitzung liefert für jedes Bild die Lage des Kopfes und beider Augen.
  // Pro Bild wird die Szene zweimal gezeichnet (linkes und rechtes Auge).
  let xrSitzung = null, xrRaum = null;
  function vorwaerts(q) {
    return [-2 * (q.x * q.z + q.w * q.y), 0, -(1 - 2 * (q.x * q.x + q.y * q.y))];
  }
  // Seitentaste (squeeze): Karte an die Position des Controllers legen, ausgerichtet vom Kopf weg
  function platziereMitController(e) {
    if (abgelaufen) return;   // nach Ablauf der Zeit nichts mehr anzeigen
    const src = e.inputSource, raum = src.gripSpace || src.targetRaySpace;
    const p = e.frame.getPose(raum, xrRaum), v = e.frame.getViewerPose(xrRaum);
    if (!p || !v) return;
    const a = p.transform.position, k = v.transform.position;
    let f = [a.x - k.x, 0, a.z - k.z];
    if (Math.hypot(f[0], f[2]) < 0.05) f = vorwaerts(v.transform.orientation);
    platziere([a.x, a.y, a.z], f);
    vomNutzerPlatziert = true;
  }
  // Abzug (select) nach dem Platzieren: Knopf "Start" – Karte und Tafeln erscheinen, die Betrachtungszeit beginnt.
  // Nur mit dem Controller, nicht mit einer Handgeste, damit niemand versehentlich startet.
  function starteBetrachtung(e) {
    if (abgelaufen || startZeit !== null || !vomNutzerPlatziert) return;
    if (e.inputSource && e.inputSource.hand) return;
    startZeit = performance.now();
  }
  // Wird für jedes Bild in der Brille aufgerufen (ca. 72–120-mal pro Sekunde)
  function xrFrame(t, frame) {
    const s = frame.session; s.requestAnimationFrame(xrFrame);
    const pose = frame.getViewerPose(xrRaum); if (!pose) return;
    const layer = s.renderState.baseLayer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer);
    // Zeit abgelaufen? Dann deckt Schwarz alles ab, auch das Kamerabild der Umgebung.
    if (startZeit !== null && performance.now() - startZeit >= DAUER_MS) abgelaufen = true;
    if (abgelaufen) { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return; }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const kp = pose.transform.position, kopf = [kp.x, kp.y, kp.z];
    if (!platziert) {
      const f = vorwaerts(pose.transform.orientation), l = Math.hypot(f[0], f[2]) || 1;
      platziere([kp.x + f[0] / l * CFG.betrachterAbstand, kp.y - CFG.tischUnterAugen, kp.z + f[2] / l * CFG.betrachterAbstand], f);
    }
    for (const view of pose.views) {
      const vp = layer.getViewport(view);
      gl.viewport(vp.x, vp.y, vp.width, vp.height);
      zeichneSzene(view.transform.inverse.matrix, view.projectionMatrix, kopf, false);
    }
  }
  // Startet die AR-Sitzung ("immersive-ar"). local-floor = Koordinaten mit dem Boden als Höhe 0.
  // Hintergrund wird durchsichtig gelöscht (clearColor 0,0,0,0), damit man die echte Umgebung sieht.
  async function starteAR() {
    try {
      const s = await navigator.xr.requestSession("immersive-ar", { optionalFeatures: ["local-floor", "hand-tracking"] });
      xrSitzung = s; vorschauAktiv = false; panel.style.display = "none"; hinweis.style.display = "none";
      // framebufferScaleFactor > 1 rechnet das Bild in höherer Auflösung: Text wird schärfer (CFG.schaerfe)
      const skal = Math.min(Math.max(CFG.schaerfe || 1, 0.5), 2);
      s.updateRenderState({ baseLayer: new XRWebGLLayer(s, gl, { alpha: true, antialias: true, framebufferScaleFactor: skal }) });
      try { xrRaum = await s.requestReferenceSpace("local-floor"); } catch (e) { xrRaum = await s.requestReferenceSpace("local"); }
      platziert = false; vomNutzerPlatziert = false;
      s.addEventListener("squeeze", platziereMitController);
      s.addEventListener("select", e => { if (!vomNutzerPlatziert) platziereMitController(e); else starteBetrachtung(e); });
      s.addEventListener("end", () => {
        xrSitzung = null; panel.style.display = "";
        platziere([0, 0.75, 0], [0, 0, -1]);
        if (abgelaufen) {
          // Nach Ablauf bleibt alles schwarz; für die nächste Person die Seite neu laden
          schwarzerHintergrund(); startBtn.disabled = true;
          statusEl.textContent = "Zeit abgelaufen. Für die nächste Person die Seite neu laden.";
        } else if (arVerfuegbar) {
          // Brille: keine Vorschau der Inhalte auf der 2D-Seite (die Zeit läuft ggf. weiter)
          schwarzerHintergrund(); statusEl.textContent = "AR-Sitzung beendet.";
        } else {
          statusEl.textContent = "AR-Sitzung beendet.";
          vorschauAktiv = true; vorschauGroesse(); requestAnimationFrame(vorschauFrame);
        }
      });
      s.requestAnimationFrame(xrFrame);
    } catch (err) {
      statusEl.textContent = "AR konnte nicht gestartet werden: " + err.message;
    }
  }

  // ---------- SCHRITT 9: Start ----------
  // Lädt Fotos, malt Tafeln und Karte, baut die Texturen, startet die Vorschau
  // und prüft, ob der Browser AR kann (nur in der Brille über HTTPS der Fall).
  async function init() {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const bilder = await Promise.all(daten.punkte.map(p => ladeBild(p.bild)));
    const mess = document.createElement("canvas").getContext("2d");
    const H = Math.ceil(Math.max(...daten.punkte.map(p => tafelLayout(mess, p).hoehe)) / 8) * 8;
    tafelH = CFG.tafelBreite * H / TB;
    await SchleiKarte.laden();   // Kartenbild bilder/karte.jpg abwarten
    const kc = document.createElement("canvas"); kc.width = 2048; kc.height = Math.round(2048 / SchleiKarte.SEITENVERHAELTNIS);
    SchleiKarte.zeichne(kc.getContext("2d"), kc.width, kc.height, daten.punkte);
    kartenH = CFG.kartenBreite * kc.height / kc.width;
    tex = {
      karte: textur(kc),
      tafeln: daten.punkte.map((p, i) => textur(zeichneTafel(p, bilder[i], H))),
      nummern: daten.punkte.map(p => textur(zeichneNummer(p.nr))),
      hinweis: textur(zeichneHinweis()),
      startKnopf: textur(zeichneStartKnopf())
    };
    berechneLayout();
    platziere([0, 0.75, 0], [0, 0, -1]);

    const fehlend = bilder.filter(b => !b).length;
    const bildInfo = fehlend ? " (" + fehlend + " Bild(er) fehlen noch im Ordner „bilder“)" : "";
    let arOk = false;
    if (navigator.xr && navigator.xr.isSessionSupported) {
      try { arOk = await navigator.xr.isSessionSupported("immersive-ar"); } catch (e) { arOk = false; }
    }
    arVerfuegbar = arOk;
    if (arOk) {
      // In der Brille keine Vorschau hinter dem Startfeld, damit niemand die Inhalte vor dem Start sieht
      vorschauAktiv = false; vorschauGroesse(); schwarzerHintergrund();
      statusEl.textContent = "Bereit." + bildInfo;
      startBtn.disabled = false; startBtn.addEventListener("click", starteAR);
    } else {
      vorschauGroesse(); requestAnimationFrame(vorschauFrame);   // PC ohne Brille: Vorschau zum Prüfen
      statusEl.textContent = (window.isSecureContext ? "AR ist auf diesem Gerät nicht verfügbar." :
        "AR braucht eine HTTPS-Adresse.") + " Öffne die Seite im Browser der Meta Quest 3. Hier siehst du nur die Vorschau." + bildInfo;
      vorschauBtn.style.display = "";
      vorschauBtn.addEventListener("click", () => { panel.style.display = "none"; hinweis.style.display = "block"; });
    }
    window.__schleiBereit = true;
  }
  init().catch(err => { statusEl.textContent = "Fehler: " + err.message; console.error(err); });
})();
