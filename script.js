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
const categoryView = document.querySelector("#category-view");
const categoryTitle = document.querySelector("#category-title");
const categoryEmpty = document.querySelector("#category-empty");
const categoryNewsGrid = document.querySelector("#category-news-grid");
const categoryNames = {
  nacional: "Nacional",
  mundo: "Mundo",
  cultura: "Cultura",
  economia: "Economía",
  deportes: "Deportes",
  tecnologia: "Tecnología",
  opinion: "Opinión",
  ambiente: "Ambiente",
  salud: "Salud",
  otra: "Otra",
};

function createCategoryCard(story) {
  const titleLink = story.querySelector(".lead-copy h1 a, .card-copy h3 a, h3 a");
  if (!titleLink) return null;

  const category = story.querySelector(".category-label")?.textContent.trim() || "";
  const summary = story.querySelector(".story-summary, .card-copy p")?.textContent.trim() || "";
  const image = story.querySelector(".lead-image img, .card-image img");
  const card = document.createElement("article");
  card.className = "news-card";
  card.dataset.category = story.dataset.category;
  card.dataset.search = `${category} ${titleLink.textContent.trim()} ${summary}`;

  if (image) {
    const mediaLink = document.createElement("a");
    mediaLink.className = "card-image image-link";
    mediaLink.href = titleLink.href;
    mediaLink.setAttribute("aria-label", `Leer: ${titleLink.textContent.trim()}`);
    if (titleLink.target) mediaLink.target = titleLink.target;
    if (titleLink.rel) mediaLink.rel = titleLink.rel;
    const imageCopy = image.cloneNode();
    imageCopy.loading = "lazy";
    mediaLink.append(imageCopy);
    card.append(mediaLink);
  }

  const copy = document.createElement("div");
  copy.className = "card-copy";
  if (category) {
    const categoryLabel = document.createElement("span");
    categoryLabel.className = "category-label";
    categoryLabel.textContent = category;
    copy.append(categoryLabel);
  }

  const heading = document.createElement("h3");
  const titleCopy = document.createElement("a");
  titleCopy.href = titleLink.href;
  titleCopy.textContent = titleLink.textContent.trim();
  if (titleLink.target) titleCopy.target = titleLink.target;
  if (titleLink.rel) titleCopy.rel = titleLink.rel;
  heading.append(titleCopy);
  copy.append(heading);

  if (summary) {
    const excerpt = document.createElement("p");
    excerpt.textContent = summary;
    copy.append(excerpt);
  }

  const time = story.querySelector("time");
  if (time) {
    const dateCopy = document.createElement("time");
    dateCopy.dateTime = time.dateTime;
    dateCopy.textContent = time.textContent.trim();
    copy.append(dateCopy);
  }
  const source = story.querySelector(".story-source");
  if (source) copy.append(source.cloneNode(true));
  card.append(copy);
  return card;
}

function renderCategoryView() {
  if (!categoryView || !categoryTitle || !categoryNewsGrid || !categoryEmpty) return;

  const slug = new URLSearchParams(window.location.search).get("seccion");
  if (!slug) return;

  const main = document.querySelector("#contenido");
  if (!main) return;

  const allStories = Array.from(main.querySelectorAll("[data-category-story]"));
  const stories = allStories
    .filter((story) => story.dataset.category === slug)
    .map(createCategoryCard)
    .filter(Boolean);
  const name = categoryNames[slug] || allStories
    .find((story) => story.dataset.category === slug)
    ?.querySelector(".category-label")?.textContent.trim().split(" · ")[0];
  if (!name) return;

  categoryTitle.textContent = name;
  categoryNewsGrid.replaceChildren(...stories);
  categoryEmpty.textContent = `Todavía no hay noticias publicadas en la sección ${name}.`;
  categoryEmpty.hidden = stories.length > 0;
  categoryView.hidden = false;

  Array.from(main.children).forEach((child) => {
    if (child !== categoryView && child !== searchStatus && !child.matches(".newsletter")) {
      child.hidden = true;
    }
  });
}

window.addEventListener("local-news-updated", renderCategoryView);
renderCategoryView();

if (searchForm && searchInput && searchForm.dataset.localSearch === "true") {
  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = searchInput.value.trim().toLocaleLowerCase("es");
    const activeCategoryCards = categoryView && !categoryView.hidden
      ? categoryView.querySelectorAll(".news-card[data-search]")
      : document.querySelectorAll(".news-card[data-search]");
    const cards = Array.from(activeCategoryCards);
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

    const searchTarget = categoryView && !categoryView.hidden
      ? categoryView
      : document.querySelector("#recientes");
    searchTarget?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  searchInput.addEventListener("search", () => {
    if (!searchInput.value.trim()) searchForm.requestSubmit();
  });
}

const newsletterForm = document.querySelector(".newsletter-form");
const newsletterStatus = document.querySelector(".newsletter-status");

if (newsletterForm && newsletterStatus) {
  newsletterForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const emailInput = newsletterForm.querySelector('input[name="email"]');
    const email = emailInput ? emailInput.value : "";
    newsletterStatus.textContent = "Guardando tu suscripción…";
    try {
      await window.FlashNoticiosoDB.newsletter.subscribe(email);
      newsletterStatus.textContent = "¡Gracias por suscribirte! Recibirás el boletín de Flash Noticioso en tu correo.";
      newsletterForm.reset();
    } catch (error) {
      newsletterStatus.textContent = error && error.code === "already-subscribed"
        ? error.message
        : `No se pudo completar la suscripción: ${error.message}`;
    }
  });
}

// Comentarios en la página de artículo
const commentForm = document.querySelector("#comment-form");
const commentStatus = document.querySelector("#comment-status");
const commentsList = document.querySelector("#comments-list");
const commentsEmpty = document.querySelector("#comments-empty");
const commentsSection = document.querySelector("#comments-section");
const articleView = document.querySelector("#local-article-view");

function formatCommentDate(iso) {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function renderComment(comment) {
  const li = document.createElement("li");
  li.className = "comment-item";
  li.dataset.id = comment.id;
  const header = document.createElement("div");
  header.className = "comment-header";
  const autor = document.createElement("strong");
  autor.className = "comment-autor";
  autor.textContent = comment.autor;
  const time = document.createElement("time");
  time.className = "comment-time";
  time.dateTime = comment.creado_en;
  time.textContent = formatCommentDate(comment.creado_en);
  header.append(autor, time);
  const contenido = document.createElement("p");
  contenido.className = "comment-contenido";
  contenido.textContent = comment.contenido;
  li.append(header, contenido);
  return li;
}

async function loadComments(noticiaId) {
  if (!commentsList || !commentsEmpty || !commentsSection) return;
  try {
    const { data, error } = await window.FlashNoticiosoDB.client
      .from("comentarios")
      .select("*")
      .eq("noticia_id", noticiaId)
      .eq("aprobado", true)
      .order("creado_en", { ascending: true });
    if (error) throw error;
    commentsList.replaceChildren(...(data || []).map(renderComment));
    commentsEmpty.hidden = (data || []).length > 0;
    commentsSection.hidden = false;
  } catch (error) {
    console.error("No se pudieron cargar los comentarios:", error);
    commentsSection.hidden = true;
  }
}

window.loadComments = loadComments;

if (commentForm && commentStatus && articleView) {
  commentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const noticiaId = new URLSearchParams(window.location.search).get("id");
    if (!noticiaId) return;
    const formData = new FormData(commentForm);
    const payload = {
      noticia_id: noticiaId,
      autor: formData.get("autor").trim(),
      contenido: formData.get("contenido").trim(),
      email: formData.get("email")?.trim() || null,
    };
    if (!payload.autor || !payload.contenido) return;
    commentStatus.textContent = "Enviando comentario…";
    try {
      const { error } = await window.FlashNoticiosoDB.client.from("comentarios").insert(payload);
      if (error) throw error;
      commentStatus.textContent = "Comentario enviado. Se publicará tras revisión editorial.";
      commentForm.reset();
    } catch (error) {
      commentStatus.textContent = `No se pudo enviar: ${error.message}`;
    }
  });
}

// Cargar comentarios al renderizar artículo local
const originalRenderArticlePage = window.renderArticlePage;
if (typeof originalRenderArticlePage === "function") {
  window.renderArticlePage = async function () {
    await originalRenderArticlePage();
    const noticiaId = new URLSearchParams(window.location.search).get("id");
    if (noticiaId) loadComments(noticiaId);
  };
} else {
  // Fallback si editorial.js aún no definió renderArticlePage
  window.addEventListener("DOMContentLoaded", () => {
    const noticiaId = new URLSearchParams(window.location.search).get("id");
    if (noticiaId) loadComments(noticiaId);
  });
}
