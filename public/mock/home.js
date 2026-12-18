// Event delegation keeps the controls working after an editor replaces a saved section.
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-step]");
  if (!button) return;
  const hero = button.closest(".hero");
  const slides = Array.from(hero.querySelectorAll(".slide"));
  const active = slides.findIndex((slide) => !slide.hidden);
  const next = (active + Number(button.dataset.step) + slides.length) % slides.length;
  slides.forEach((slide, i) => {
    slide.hidden = i !== next;
  });
  hero.querySelector(".step").textContent = String(next + 1).padStart(2, "0");
  hero.style.setProperty("--progress", ((next + 1) * 100) / slides.length + "%");
});
