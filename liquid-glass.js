// Liquid glass: każda karta .card pokazuje ten sam wycinek zdjęcia co tło swojej sceny,
// zakrzywiony przy krawędzi szkła filtrem SVG. Scena = element z atrybutem data-glass-scene,
// zdjęcie tła = element z data-glass-photo w jej wnętrzu (hero u góry i kontakt na dole strony).
(() => {
  const source = document.querySelector('link[rel="preload"][as="image"]').href;
  const svgNS = "http://www.w3.org/2000/svg";
  let lensCount = 0;

  function svgElement(name, attributes) {
    const element = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }

  // Red and green encode the horizontal and vertical offsets of the lens.
  // The bevel follows the rounded rectangle, including the arcs at each corner.
  function lensMap(width, height, radius) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(width, height);
    const bevel = Math.min(30, height * 0.26);
    const strength = bevel * 1.25;
    const scale = 2 * (strength + Math.max(width, height) * 0.04 + 1);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = x + 0.5 - width / 2;
        const py = y + 0.5 - height / 2;
        const qx = Math.abs(px) - width / 2 + radius;
        const qy = Math.abs(py) - height / 2 + radius;
        const arc = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
        const depth = radius - arc - Math.min(Math.max(qx, qy), 0);
        const nx = arc ? Math.max(qx, 0) / arc : Number(qx > qy);
        const ny = arc ? Math.max(qy, 0) / arc : Number(qy >= qx);
        const edge = Math.max(0, 1 - Math.max(0, depth) / bevel);
        const bend = strength * edge * edge;
        const dx = -px * 0.075 - Math.sign(px) * nx * bend;
        const dy = -py * 0.075 - Math.sign(py) * ny * bend;
        const i = 4 * (y * width + x);
        pixels.data[i] = 255 * (0.5 + dx / scale);
        pixels.data[i + 1] = 255 * (0.5 + dy / scale);
        pixels.data[i + 3] = 255;
      }
    }
    context.putImageData(pixels, 0, 0);
    return { href: canvas.toDataURL(), scale };
  }

  function makeLens(card) {
    const svg = svgElement("svg", { class: "glass-lens", "aria-hidden": "true", focusable: "false" });
    const defs = svgElement("defs", {});
    const id = "refraction-" + lensCount++;
    const filter = svgElement("filter", { id, filterUnits: "userSpaceOnUse", x: 0, y: 0, "color-interpolation-filters": "sRGB" });
    const map = svgElement("feImage", { preserveAspectRatio: "none", x: 0, y: 0, result: "lens" });
    const displacement = svgElement("feDisplacementMap", { in: "SourceGraphic", in2: "lens", xChannelSelector: "R", yChannelSelector: "G" });
    const surface = svgElement("g", { filter: "url(#" + id + ")" });
    const picture = svgElement("image", { href: source, preserveAspectRatio: "none" });
    const vignette = svgElement("image", { href: "assets/winieta.svg", preserveAspectRatio: "none" });
    filter.append(map, displacement);
    defs.append(filter);
    surface.append(picture, vignette);
    svg.append(defs, surface);
    card.prepend(svg);
    return { card, svg, filter, map, displacement, picture, vignette };
  }

  const scenes = Array.from(document.querySelectorAll("[data-glass-scene]"), scene => ({
    photo: scene.querySelector("[data-glass-photo]"),
    lenses: Array.from(scene.querySelectorAll(".card"), makeLens),
    crop: [0.5, 0.5]
  })).filter(scene => scene.photo && scene.lenses.length);
  const texture = new Image();
  let frame = 0;

  function paint() {
    frame = 0;
    for (const scene of scenes) {
      const background = scene.photo.getBoundingClientRect();
      if (background.bottom < 0 || background.top > window.innerHeight) continue;
      const zoom = Math.max(background.width / texture.naturalWidth, background.height / texture.naturalHeight);
      const width = texture.naturalWidth * zoom;
      const height = texture.naturalHeight * zoom;
      const left = background.left + (background.width - width) * scene.crop[0];
      const top = background.top + (background.height - height) * scene.crop[1];
      const bounds = scene.lenses.map(lens => lens.svg.getBoundingClientRect());
      for (const [i, lens] of scene.lenses.entries()) {
        if (bounds[i].bottom < 0 || bounds[i].top > window.innerHeight) continue;
        lens.vignette.setAttribute("x", background.left - bounds[i].left);
        lens.vignette.setAttribute("y", background.top - bounds[i].top);
        lens.vignette.setAttribute("width", background.width);
        lens.vignette.setAttribute("height", background.height);
        lens.picture.setAttribute("x", left - bounds[i].left);
        lens.picture.setAttribute("y", top - bounds[i].top);
        lens.picture.setAttribute("width", width);
        lens.picture.setAttribute("height", height);
      }
    }
  }

  function schedulePaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function resize() {
    const maps = new Map();
    for (const scene of scenes) {
      // Tło ma kilka warstw (gradient + zdjęcie); pozycja zdjęcia to ostatnia wartość na liście.
      const style = getComputedStyle(scene.photo);
      scene.crop = [style.backgroundPositionX, style.backgroundPositionY].map(value => {
        const share = parseFloat(value.split(",").pop()) / 100;
        return Number.isFinite(share) ? share : 0.5;
      });
      for (const lens of scene.lenses) {
        const width = lens.card.clientWidth;
        const height = lens.card.clientHeight;
        const radius = parseFloat(getComputedStyle(lens.card).borderTopLeftRadius);
        const key = [width, height, radius].join("-");
        if (!width || !height || lens.key === key) continue;
        lens.key = key;
        if (!maps.has(key)) maps.set(key, lensMap(width, height, radius));
        const { href, scale } = maps.get(key);
        for (const element of [lens.filter, lens.map]) {
          element.setAttribute("width", width);
          element.setAttribute("height", height);
        }
        lens.map.setAttribute("href", href);
        lens.displacement.setAttribute("scale", scale);
      }
    }
    schedulePaint();
  }

  texture.onload = () => {
    resize();
    const observer = new ResizeObserver(resize);
    for (const scene of scenes) {
      observer.observe(scene.photo);
      for (const lens of scene.lenses) observer.observe(lens.card);
    }
    window.addEventListener("scroll", schedulePaint, { passive: true });
  };
  texture.src = source;
})();
