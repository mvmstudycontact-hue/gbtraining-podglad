const scene = document.querySelector(".hero-scene");
const content = scene.querySelector(".hero");
const cards = scene.querySelector(".cards");
const photo = scene.querySelector(".hero-photo");

function sizePhotoTrack() {
  const box = cards.getBoundingClientRect();
  const cardsCenter = box.top - content.getBoundingClientRect().top + box.height / 2;
  const viewportHeight = photo.offsetHeight;

  // Sticky releases when the bottom of its track reaches the viewport bottom.
  scene.style.minHeight = Math.max(viewportHeight, cardsCenter + viewportHeight / 2) + "px";
}

sizePhotoTrack();
const layoutObserver = new ResizeObserver(sizePhotoTrack);
for (const element of [content, cards, photo]) layoutObserver.observe(element);
