// Kontrast aller sichtbaren Texte im Browser (WCAG AA) – für die Rauchtests (web-smoke.cjs, web-household.cjs):
//   const text = await page.evaluate(contrastScan); // { scheme, body, texts, low }

/**
 * Läuft im Browser: Schema am Dokument, Hintergrund der Seite und jeder sichtbare Text mit Buchstaben oder Ziffern
 * gegen seinen Hintergrund (durchsichtige Flächen darüber verrechnet). Unter 4,5 : 1 (große Schrift 3 : 1) kommt in
 * `low`. Gedimmtes (Deckkraft unter 1, z. B. abgehakte Zeilen oder gesperrte Knöpfe) und Verstecktes zählt nicht.
 */
function contrastScan() {
  const parse = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const v = m[1].split(",").map((x) => parseFloat(x));
    return [v[0], v[1], v[2], v[3] ?? 1];
  };
  const channel = (x) => {
    const c = x / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const blend = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
  const background = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c[3] > 0) {
        layers.push(c);
        if (c[3] >= 1) break;
      }
    }
    return layers.reverse().reduce((acc, layer) => blend(layer, acc), [255, 255, 255]);
  };
  const dimmed = (el) => {
    for (let e = el; e; e = e.parentElement) {
      if (parseFloat(getComputedStyle(e).opacity) < 1 || e.getAttribute("aria-hidden") === "true") return true;
    }
    return false;
  };
  const low = [];
  let texts = 0;
  for (const el of document.querySelectorAll("body *")) {
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join("")
      .trim();
    if (!own || !/[\p{L}\p{N}]/u.test(own)) continue;
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (box.width === 0 || box.height === 0 || style.visibility === "hidden" || dimmed(el)) continue;
    texts++;
    const bg = background(el);
    const [a, b] = [luminance(blend(parse(style.color), bg)), luminance(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (parseInt(style.fontWeight, 10) >= 700 && size >= 18.66);
    if (ratio < (large ? 3 : 4.5)) low.push(`„${own.slice(0, 40)}“ ${ratio.toFixed(2)} : 1 (${style.color} auf rgb(${bg.map(Math.round).join(", ")}))`);
  }
  return { scheme: document.documentElement.style.colorScheme, body: getComputedStyle(document.body).backgroundColor, texts, low };
}

module.exports = { contrastScan };
