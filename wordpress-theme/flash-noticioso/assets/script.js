"use strict";

const menuButton = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector(".primary-nav");

if (menuButton && primaryNav) {
  menuButton.addEventListener("click", () => {
    const isExpanded = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isExpanded));
    menuButton.querySelector(".visually-hidden").textContent = isExpanded
      ? "Abrir menú de navegación"
      : "Cerrar menú de navegación";
    primaryNav.classList.toggle("is-open", !isExpanded);
  });
}

const searchForm = document.querySelector(".search-form");
const searchInput = document.querySelector("#site-search");
const searchStatus = document.querySelector(".search-status");

if (searchForm && searchInput && searchForm.dataset.localSearch === "true") {
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = searchInput.value.trim().toLocaleLowerCase("es");
    const cards = Array.from(document.querySelectorAll(".news-card[data-search]"));
    let visibleCount = 0;

    cards.forEach((card) => {
      const searchableText = `${card.dataset.search} ${card.textContent}`.toLocaleLowerCase("es");
      const isMatch = !query || searchableText.includes(query);
      card.hidden = !isMatch;
      if (isMatch) visibleCount += 1;
    });

    if (searchStatus) {
      searchStatus.textContent = query
        ? visibleCount
          ? `${visibleCount} noticia${visibleCount === 1 ? "" : "s"} encontrada${visibleCount === 1 ? "" : "s"} para “${searchInput.value.trim()}”.`
          : `No encontramos noticias para “${searchInput.value.trim()}”. Prueba con otro término.`
        : "";
    }

    document.querySelector("#recientes")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  searchInput.addEventListener("search", () => {
    if (!searchInput.value.trim()) searchForm.requestSubmit();
  });
}

const newsletterForm = document.querySelector(".newsletter-form");
const newsletterStatus = document.querySelector(".newsletter-status");

if (newsletterForm && newsletterStatus) {
  newsletterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    newsletterStatus.textContent = "Gracias. La suscripción estará disponible cuando conectemos el servicio de boletín.";
    newsletterForm.reset();
  });
}
