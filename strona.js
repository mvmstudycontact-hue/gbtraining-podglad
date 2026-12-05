// Zachowania białej części strony: menu, zakładki oferty, pierścień obszarów, galeria, animacje wejścia.
(() => {
  document.documentElement.classList.add("js");

  const year = document.querySelector("[data-year]");
  if (year) year.textContent = new Date().getFullYear();

  // --- Pojawianie się elementów przy przewijaniu ---
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-in");
      reveal.unobserve(entry.target);
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });
  for (const element of document.querySelectorAll("[data-reveal]")) reveal.observe(element);

  // --- Menu mobilne ---
  const bar = document.querySelector(".site-nav");
  const toggle = bar && bar.querySelector(".nav-toggle");
  const menu = bar && bar.querySelector("nav");
  if (!toggle || !menu) return;
  function setMenu(open) {
    bar.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.addEventListener("click", () => setMenu(!bar.classList.contains("is-open")));
  menu.addEventListener("click", event => { if (event.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") setMenu(false); });

  // --- Podświetlenie aktualnej sekcji w menu ---
  const links = Array.from(menu.querySelectorAll('a[href^="#"]:not(.btn)'));
  const targets = links.map(link => document.querySelector(link.getAttribute("href")));
  let spyFrame = 0;
  function spy() {
    spyFrame = 0;
    const middle = window.innerHeight * 0.45;
    let current = 0;
    targets.forEach((target, i) => { if (target && target.getBoundingClientRect().top <= middle) current = i; });
    links.forEach((link, i) => {
      if (i === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", () => { if (!spyFrame) spyFrame = requestAnimationFrame(spy); }, { passive: true });
  spy();

  // --- Oferta: wybór formy treningu ---
  const tabs = Array.from(document.querySelectorAll('.seg [role="tab"]'));
  function selectTab(tab, focus) {
    for (const other of tabs) {
      const on = other === tab;
      other.setAttribute("aria-selected", String(on));
      other.tabIndex = on ? 0 : -1;
      document.getElementById(other.getAttribute("aria-controls")).hidden = !on;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      selectTab(tabs[(i + step + tabs.length) % tabs.length], true);
    });
  });
  if (tabs.length) selectTab(tabs[0]);

  // --- Obszary rozwoju: lista opisów ćwiczeń ---
  const areas = Array.from(document.querySelectorAll(".area-list li"));
  const segments = [...document.querySelectorAll(".ring-seg")];
  const core = document.querySelector(".ring-core");
  segments.forEach((segment, i) => {
    segment.addEventListener("click", () => selectArea(i));
    segment.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectArea(i);
      }
    });
  });
  function selectArea(index) {
    segments.forEach((segment, i) => {
      segment.classList.toggle("is-on", i === index);
      segment.setAttribute("aria-pressed", String(i === index));
    });
    core.querySelector(".num").textContent = areas[index].querySelector(".idx").textContent;
    core.querySelector("b").textContent = segments[index].getAttribute("aria-label");
    areas.forEach((area, i) => {
      area.classList.toggle("is-on", i === index);
      area.querySelector("button").setAttribute("aria-expanded", String(i === index));
    });
  }
  areas.forEach((area, i) => area.querySelector("button").addEventListener("click", () => selectArea(i)));

  // --- Galeria: powiększanie zdjęć ---
  const box = document.querySelector(".lightbox");
  if (box && box.showModal) {
    const image = box.querySelector("img");
    const caption = box.querySelector("figcaption");
    for (const tile of document.querySelectorAll(".tile[data-full]")) {
      tile.addEventListener("click", () => {
        image.src = tile.dataset.full;
        image.alt = tile.querySelector("img").alt;
        caption.textContent = tile.dataset.caption || "";
        box.showModal();
      });
    }
    box.addEventListener("click", event => { if (event.target === box) box.close(); });
  }
})();
