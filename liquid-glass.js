// Liquid glass: każda karta .card pokazuje ten sam wycinek zdjęcia co tło swojej sceny,
// zakrzywiony przy krawędzi szkła. Scena = element z atrybutem data-glass-scene,
// zdjęcie tła = element z data-glass-photo w jej wnętrzu (hero u góry i kontakt na dole strony).
//
// Wydajność: soczewki rysuje WebGL (karta graficzna), jedno płótno <canvas> na scenę,
// pod wszystkimi kartami tej sceny. Przy przewijaniu zmieniają się tylko dwie liczby
// (położenie zdjęcia względem karty), więc klatka kosztuje ułamek milisekundy.
// Gdy WebGL jest niedostępny, działa dawna wersja z filtrem SVG (wolniejsza, ten sam wygląd).
(() => {
  const source = document.querySelector('link[rel="preload"][as="image"]').href;
  const scenes = Array.from(document.querySelectorAll("[data-glass-scene]"), scene => ({
    element: scene,
    photo: scene.querySelector("[data-glass-photo]"),
    cards: Array.from(scene.querySelectorAll(".card")),
    crop: [0.5, 0.5],
    visible: true
  })).filter(scene => scene.photo && scene.cards.length);
  if (!scenes.length) return;

  const texture = new Image();
  let frame = 0;

  // Kształt soczewki: fazowana krawędź prostokąta z zaokrąglonymi rogami.
  // Te same wzory co w mapie przemieszczeń wersji SVG (lensMap poniżej).
  const bevelFor = height => Math.min(30, height * 0.26);

  // Winieta z assets/winieta.svg: gradient radialny r = 71%, przezroczystość czerni w punktach.
  const VIGNETTE = [[0.32, 0], [0.54, 0.045], [0.72, 0.16], [0.88, 0.29], [1, 0.39]];

  /* ---------------- WebGL ---------------- */

  const VERTEX = `
    attribute vec2 a_corner;
    uniform vec2 u_size;
    varying vec2 v_pos;
    void main() {
      v_pos = a_corner * u_size;
      gl_Position = vec4(a_corner.x * 2.0 - 1.0, 1.0 - a_corner.y * 2.0, 0.0, 1.0);
    }`;

  const FRAGMENT = `
    precision highp float;
    uniform sampler2D u_photo;
    uniform vec2 u_size;
    uniform float u_radius;
    uniform float u_bevel;
    uniform float u_strength;
    uniform float u_dpr;
    uniform float u_opacity;
    uniform vec4 u_image;
    uniform vec4 u_backdrop;
    varying vec2 v_pos;

    float vignette(float t) {
      ${VIGNETTE.slice(1).map(([at, alpha], i) => {
        const [from, start] = VIGNETTE[i];
        return `if (t < ${at.toFixed(3)}) return mix(${start.toFixed(3)}, ${alpha.toFixed(3)}, clamp((t - ${from.toFixed(3)}) / ${(at - from).toFixed(3)}, 0.0, 1.0));`;
      }).join("\n      ")}
      return ${VIGNETTE[VIGNETTE.length - 1][1].toFixed(3)};
    }

    void main() {
      vec2 p = v_pos - u_size * 0.5;
      vec2 q = abs(p) - u_size * 0.5 + u_radius;
      vec2 outside = max(q, 0.0);
      float arc = length(outside);
      float depth = u_radius - arc - min(max(q.x, q.y), 0.0);
      vec2 normal = arc > 0.0 ? outside / arc : vec2(q.x > q.y ? 1.0 : 0.0, q.y >= q.x ? 1.0 : 0.0);
      float edge = max(0.0, 1.0 - max(0.0, depth) / u_bevel);
      float bend = u_strength * edge * edge;
      vec2 sampleAt = v_pos - p * 0.075 - sign(p) * normal * bend;

      vec3 color = texture2D(u_photo, clamp((sampleAt - u_image.xy) / u_image.zw, 0.0, 1.0)).rgb;
      float shade = vignette(length((sampleAt - u_backdrop.xy) / u_backdrop.zw - 0.5) / 0.71);
      color *= 1.0 - shade;

      float alpha = clamp(depth * u_dpr + 0.5, 0.0, 1.0) * u_opacity;
      gl_FragColor = vec4(color * alpha, alpha);
    }`;

  function compile(gl, type, text) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  function setupWebGL(scene) {
    const container = scene.cards[0].parentElement;
    if (scene.cards.some(card => card.parentElement !== container)) return false;

    const canvas = document.createElement("canvas");
    canvas.className = "glass-canvas";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) return false;

    function init() {
      const program = gl.createProgram();
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);

      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const corner = gl.getAttribLocation(program, "a_corner");
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.clearColor(0, 0, 0, 0);

      const uniforms = {};
      for (const name of ["u_photo", "u_size", "u_radius", "u_bevel", "u_strength", "u_dpr", "u_opacity", "u_image", "u_backdrop"]) {
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      gl.uniform1i(uniforms.u_photo, 0);
      scene.uniforms = uniforms;
    }

    try { init(); } catch (error) { console.warn("Liquid glass: WebGL niedostępny, używam SVG.", error); return false; }

    canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); scene.lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { scene.lost = false; init(); schedulePaint(); });

    container.classList.add("has-glass-canvas");
    container.prepend(canvas);
    Object.assign(scene, { gl, canvas, container, draw: drawWebGL });
    return true;
  }

  function sizeWebGL(scene) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(scene.container.clientWidth * dpr);
    const height = Math.round(scene.container.clientHeight * dpr);
    if (scene.canvas.width !== width || scene.canvas.height !== height) {
      scene.canvas.width = width;
      scene.canvas.height = height;
    }
    scene.dpr = dpr;
    scene.shapes = scene.cards.map(card => {
      const style = getComputedStyle(card);
      return {
        radius: parseFloat(style.borderTopLeftRadius) || 0,
        opacity: 0.94
      };
    });
  }

  function drawWebGL(scene, background, image) {
    const { gl, uniforms, dpr } = scene;
    if (scene.lost) return;
    const box = scene.canvas.getBoundingClientRect();
    gl.viewport(0, 0, scene.canvas.width, scene.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniforms.u_dpr, dpr);

    scene.cards.forEach((card, i) => {
      const rect = card.getBoundingClientRect();
      // Soczewka leży wewnątrz obramowania karty (1 px), tak jak dawna warstwa .glass-lens.
      const left = rect.left + card.clientLeft;
      const top = rect.top + card.clientTop;
      const width = card.clientWidth;
      const height = card.clientHeight;
      if (!width || !height || top > window.innerHeight || top + height < 0) return;
      const shape = scene.shapes[i];

      gl.viewport(
        Math.round((left - box.left) * dpr),
        Math.round(scene.canvas.height - (top - box.top + height) * dpr),
        Math.round(width * dpr),
        Math.round(height * dpr)
      );
      gl.uniform2f(uniforms.u_size, width, height);
      gl.uniform1f(uniforms.u_radius, Math.min(shape.radius, width / 2, height / 2));
      const bevel = bevelFor(height);
      gl.uniform1f(uniforms.u_bevel, bevel);
      gl.uniform1f(uniforms.u_strength, bevel * 1.25);
      gl.uniform1f(uniforms.u_opacity, shape.opacity);
      gl.uniform4f(uniforms.u_image, image.left - left, image.top - top, image.width, image.height);
      gl.uniform4f(uniforms.u_backdrop, background.left - left, background.top - top, background.width, background.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }

  /* ---------------- SVG (zapas) ---------------- */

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
    const bevel = bevelFor(height);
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

  function setupSVG(scene) {
    scene.lenses = scene.cards.map(makeLens);
    scene.draw = drawSVG;
  }

  function sizeSVG(scene, maps) {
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

  function drawSVG(scene, background, image) {
    for (const lens of scene.lenses) {
      const bounds = lens.svg.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight) continue;
      lens.vignette.setAttribute("x", background.left - bounds.left);
      lens.vignette.setAttribute("y", background.top - bounds.top);
      lens.vignette.setAttribute("width", background.width);
      lens.vignette.setAttribute("height", background.height);
      lens.picture.setAttribute("x", image.left - bounds.left);
      lens.picture.setAttribute("y", image.top - bounds.top);
      lens.picture.setAttribute("width", image.width);
      lens.picture.setAttribute("height", image.height);
    }
  }

  /* ---------------- Wspólne ---------------- */

  function paint() {
    frame = 0;
    let moving = false;
    for (const scene of scenes) {
      if (!scene.visible) continue;
      const background = scene.photo.getBoundingClientRect();
      if (background.bottom < 0 || background.top > window.innerHeight) continue;
      const zoom = Math.max(background.width / texture.naturalWidth, background.height / texture.naturalHeight);
      const width = texture.naturalWidth * zoom;
      const height = texture.naturalHeight * zoom;
      const image = {
        left: background.left + (background.width - width) * scene.crop[0],
        top: background.top + (background.height - height) * scene.crop[1],
        width,
        height
      };
      scene.draw(scene, background, image);
      // Karta w trakcie przejścia (np. uniesienie po najechaniu) potrzebuje kolejnych klatek.
      if (scene.cards.some(card => card.getAnimations().length)) moving = true;
    }
    if (moving) schedulePaint();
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
      if (scene.gl) sizeWebGL(scene);
      else sizeSVG(scene, maps);
    }
    schedulePaint();
  }

  texture.onload = () => {
    for (const scene of scenes) if (!setupWebGL(scene)) setupSVG(scene);
    resize();
    const observer = new ResizeObserver(resize);
    for (const scene of scenes) {
      observer.observe(scene.photo);
      for (const card of scene.cards) observer.observe(card);
      if (scene.container) observer.observe(scene.container);
    }
    // Sceny poza ekranem nie są w ogóle liczone.
    const visibility = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const scene = scenes.find(item => item.element === entry.target);
        if (scene) scene.visible = entry.isIntersecting;
      }
      schedulePaint();
    });
    for (const scene of scenes) visibility.observe(scene.element);
    for (const scene of scenes) for (const card of scene.cards) card.addEventListener("transitionrun", schedulePaint);
    window.addEventListener("scroll", schedulePaint, { passive: true });
  };
  texture.src = source;
})();
