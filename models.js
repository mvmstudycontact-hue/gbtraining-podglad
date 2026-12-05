// Makiety oferty: piłka porusza się po trasie ćwiczenia w pętli (bez przycisków i bez przybliżania).
// Mapa obszaru: kliknięcie nazwy miasta podświetla jego granice.
(() => {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const RUN = 4200;   // przejście trasy (ms)
  const REST = 700;   // krótka pauza na końcu trasy przed kolejnym powtórzeniem

  for (const stage of document.querySelectorAll(".drill-stage")) {
    const path = stage.querySelector(".drill-path path");
    const marker = stage.querySelector(".drill-path circle");
    if (!path || !marker) continue;
    const length = path.getTotalLength();
    let frame = 0;
    let start = 0;

    function place(progress) {
      const point = path.getPointAtLength(length * progress);
      marker.setAttribute("cx", point.x);
      marker.setAttribute("cy", point.y);
    }
    function tick(time) {
      if (!start) start = time;
      const t = (time - start) % (RUN + REST);
      place(Math.min(1, t / RUN));
      frame = requestAnimationFrame(tick);
    }
    function play() { if (!frame && !still.matches) frame = requestAnimationFrame(tick); }
    function pause() { cancelAnimationFrame(frame); frame = 0; }

    place(still.matches ? 1 : 0);
    // Animacja działa tylko wtedy, gdy makieta jest widoczna (ukryte zakładki i przewinięte sekcje nie zużywają procesora).
    new IntersectionObserver(entries => { entries[0].isIntersecting ? play() : pause(); }).observe(stage);
  }

  const region = document.querySelector(".region-model");
  if (region) {
    const note = region.querySelector(".region-note");
    region.querySelectorAll(".city-pin").forEach(button => button.addEventListener("click", () => {
      const city = button.dataset.city;
      for (const pin of region.querySelectorAll(".city-pin")) pin.setAttribute("aria-pressed", String(pin === button));
      for (const shape of region.querySelectorAll(".city-shapes path")) shape.classList.toggle("is-on", shape.dataset.city === city);
      if (note) note.textContent = city + " i okolice · Boisko ustalamy przy zapisie.";
    }));
  }
})();
