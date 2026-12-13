/*
  ============================================================
  inhalte.js – die gemeinsamen Inhalte für BEIDE Bedingungen
  ============================================================
  Website (website.html) und AR-Szene (ar.html) lesen beide diese Datei.
  Texte, Bilder und Bildnachweise änderst du NUR hier. So bleiben beide
  Bedingungen automatisch identisch.

  Wie die Datei aufgebaut ist (JavaScript-Grundlagen):
  - "window.SCHLEI = { ... }" legt ein Objekt mit dem Namen SCHLEI an.
    Ein Objekt ist eine Sammlung von Feldern in der Form  name: wert.
  - "punkte: [ ... ]" ist eine Liste (Array) mit sechs Objekten, eines pro Infopunkt.
  - Texte stehen in Anführungszeichen "…". Zwischen den Feldern steht ein Komma.
    Fehlt ein Komma oder ein Anführungszeichen, zeigt die Seite nichts mehr an.
    Den Fehler siehst du dann im Browser mit F12 unter "Konsole".

  Die Felder eines Punktes:
  - nr:           Nummer auf Karte und Tafel
  - titel, text:  Überschrift und Infotext
  - bild:         Pfad zum Foto im Ordner "bilder"
  - bildnachweis: Urheber und Lizenz (steht klein unter dem Bild)
  - ort:          Lage der Nummer auf der Karte; lon = Längengrad (9,…), lat = Breitengrad (54,…)
                  Achtung: OpenStreetMap zeigt die Reihenfolge Breitengrad, Längengrad.

  Die Fotos stammen von Wikimedia Commons (Lizenzen am 12.12.2026 geprüft).
  Die genauen Dateinamen und Download-Links stehen in bilder/LIESMICH.txt.
*/
window.SCHLEI = {
  titel: "Die Schlei",
  untertitel: "Sechs Informationspunkte zur Schlei-Region",
  punkte: [
    {
      nr: 1,
      titel: "Die Schlei – ein Arm der Ostsee",
      text: "Die Schlei ist kein Fluss, sondern ein schmaler Meeresarm der Ostsee, dessen Landschaft von der letzten Eiszeit geformt wurde. Fachleute nennen eine solche Bucht Förde. Die Schlei reicht rund 42 Kilometer weit von Schleimünde an der Ostsee bis nach Schleswig. Ihre Uferlinie ist etwa 151 Kilometer lang.",
      bild: "bilder/1.jpg",            // Commons: "Mündung Schlei.jpg"
      bildnachweis: "Foto: Nexo20, CC BY-SA 4.0, Wikimedia Commons (Ausschnitt)",
      ort: { lon: 10.036, lat: 54.672 }
    },
    {
      nr: 2,
      titel: "Naturpark Schlei",
      text: "Die Schlei ist das Herzstück des Naturparks Schlei, des nördlichsten Naturparks in Deutschland. Erkunden lässt sich die Landschaft am besten langsam: zu Fuß, mit dem Fahrrad oder vom Wasser aus.",
      bild: "bilder/2.jpg",            // Commons: "Rapsblüte in typischer Knicklandschaft im Naturpark Schlei.jpg"
      bildnachweis: "Foto: ThomasLendt, CC BY-SA 4.0, Wikimedia Commons (Ausschnitt)",
      ort: { lon: 9.703, lat: 54.513 }  // Thema, kein genauer Ort
    },
    {
      nr: 3,
      titel: "Ein nachhaltiges Reiseziel",
      text: "Die Urlaubsregion Ostseefjord Schlei ist seit 2018 als nachhaltiges Reiseziel zertifiziert. Statt auf immer mehr Gäste setzt die Region bewusst auf Qualität und auf begrenztes Wachstum.",
      bild: "bilder/3.jpg",            // Commons: "Ein Fischerboot am Ufer der Schlei.jpg"
      bildnachweis: "Foto: JuttaGreen, CC BY-SA 4.0, Wikimedia Commons (Ausschnitt)",
      ort: { lon: 9.835, lat: 54.598 }  // Thema, kein genauer Ort
    },
    {
      nr: 4,
      titel: "Haithabu",
      text: "Nahe der Stadt Schleswig lag die Wikingersiedlung Haithabu. Im frühen Mittelalter war sie einer der wichtigsten Handelsorte Nordeuropas. Gemeinsam mit dem Danewerk gehört Haithabu seit 2018 zum UNESCO-Welterbe.",
      bild: "bilder/4.jpg",            // Commons: "Haithabu-Wikingerhaeuser.JPG"
      bildnachweis: "Foto: Frank Baldus (Ökologix), gemeinfrei, Wikimedia Commons (Ausschnitt)",
      ort: { lon: 9.566, lat: 54.491 }
    },
    {
      nr: 5,
      titel: "Der Heringszaun in Kappeln",
      text: "In Kappeln steht ein historischer Heringszaun aus Holzpfählen – vermutlich der letzte seiner Art in Europa. Er wurde 1451 erstmals urkundlich erwähnt. Der Zaun nutzt den Zug der Heringe, die im Frühjahr zum Laichen in die Schlei schwimmen, und leitet sie in eine Fangkammer.",
      bild: "bilder/5.jpg",            // Commons: "12-08 Kappeln Heringszaun 07.JPG"
      bildnachweis: "© Achim Raschka / CC BY-SA 4.0 (via Wikimedia Commons), Ausschnitt",
      ort: { lon: 9.947, lat: 54.661 }
    },
    {
      nr: 6,
      titel: "Arnis",
      text: "An der Schlei liegt auch Arnis, die kleinste Stadt Deutschlands – gemessen an Einwohnern und an Fläche. Gegründet wurde Arnis 1667 von Familien aus Kappeln.",
      bild: "bilder/6.jpg",            // Commons: "Arnis, view across the Schlei.jpg"
      bildnachweis: "Foto: Dguendel, CC BY 3.0, Wikimedia Commons (Ausschnitt)",
      ort: { lon: 9.932, lat: 54.631 }
    }
  ]
};
