"use strict";

(() => {
  const objectUrls = new WeakMap();
  const dataStore = window.FlashNoticiosoDB;
  const channelLinks = [
    ["whatsapp", "Canal de WhatsApp"],
    ["instagram", "Instagram"],
    ["facebook", "Facebook"],
    ["youtube", "YouTube"],
    ["tiktok", "TikTok"],
    ["telegram", "Telegram"],
  ];
  const channelUrlFields = channelLinks.map(([key]) => key).concat(["other"]);
  const emptyChannelSettings = Object.freeze({
    invite: "",
    other_label: "",
    whatsapp: "",
    instagram: "",
    facebook: "",
    youtube: "",
    tiktok: "",
    telegram: "",
    other: "",
  });
  let channelSubscription = null;
  let channelRetryTimer = null;
  let articlesSubscription = null;
  let articlesRetryTimer = null;
  let articlesPollTimer = null;
  let articlesRefreshTimer = null;
  let articlesRefreshInFlight = false;
  let articlesRefreshQueued = false;
  let liveArticlesStarted = false;

  function normalizeExternalUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  }

  function channelValidationError(fieldName, message) {
    const error = new Error(message);
    error.fieldName = fieldName;
    return error;
  }

  function normalizeChannelSettings(source) {
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      throw new Error("La configuración de canales debe ser un objeto JSON.");
    }

    const settings = {};
    for (const name of ["invite", "other_label"]) {
      const value = source[name];
      if (value != null && typeof value !== "string") {
        throw channelValidationError(name, "El texto de invitación y el nombre del otro canal deben ser texto.");
      }
      settings[name] = value ? value.trim() : "";
    }

    for (const name of channelUrlFields) {
      const value = source[name] == null ? "" : source[name];
      if (typeof value !== "string") {
        throw channelValidationError(name, "Cada enlace debe ser texto.");
      }
      const trimmedValue = value.trim();
      const url = normalizeExternalUrl(trimmedValue);
      if (trimmedValue && !url) {
        const label = channelLinks.find(([key]) => key === name)?.[1] || "el otro canal";
        throw channelValidationError(name, `El enlace de ${label} debe ser una URL válida que comience con http:// o https://.`);
      }
      settings[name] = url;
    }

    if (settings.other && !settings.other_label) settings.other_label = "Otro canal";
    return settings;
  }

  async function loadPublishedChannelSettings() {
    const settings = await dataStore.channels.readPublished();
    return normalizeChannelSettings(settings || emptyChannelSettings);
  }

  function renderChannelSettings(settings) {
    const section = document.querySelector("#channel-links");
    const invite = document.querySelector("#channel-invite");
    const list = document.querySelector("#channel-link-list");
    const status = document.querySelector("#channel-load-status");
    if (!section || !invite || !list) return;

    const fragment = document.createDocumentFragment();
    let count = 0;
    channelLinks.concat([["other", settings.other_label || "Otro canal"]])
      .forEach(([key, label]) => {
        const url = normalizeExternalUrl(settings[key]);
        if (!url) return;
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `${label} ↗`;
        fragment.append(link);
        count += 1;
      });
    list.replaceChildren(fragment);
    invite.textContent = settings.invite || "Síguenos en nuestros canales oficiales.";
    if (status) setStatus(status, "", false);
    section.hidden = count === 0;
  }

  function scheduleChannelResubscribe(status) {
    if (channelRetryTimer) return;
    channelRetryTimer = window.setTimeout(() => {
      channelRetryTimer = null;
      subscribeToChannels(status);
    }, 5000);
  }

  function subscribeToChannels(status) {
    if (channelSubscription || !dataStore || !dataStore.channels || typeof dataStore.channels.subscribeToChanges !== "function") return;
    try {
      channelSubscription = dataStore.channels.subscribeToChanges((updatedSettings) => {
        try {
          renderChannelSettings(normalizeChannelSettings(updatedSettings || emptyChannelSettings));
        } catch (error) {
          console.error("La actualización recibida de los canales no es válida.", error);
          const statusEl = document.querySelector("#channel-load-status") || status;
          const section = document.querySelector("#channel-links");
          if (statusEl) setStatus(statusEl, `No se pudieron actualizar los canales: ${error.message}`, true);
          if (section) section.hidden = false;
        }
      }, (error) => {
        console.error("No se pudo mantener la actualización instantánea de los canales.", error);
        const stale = channelSubscription;
        channelSubscription = null;
        if (stale && dataStore.unsubscribe) dataStore.unsubscribe(stale);
        const statusEl = document.querySelector("#channel-load-status") || status;
        const section = document.querySelector("#channel-links");
        if (statusEl) setStatus(statusEl, `No se pudo mantener la conexión en tiempo real: ${error.message}`, true);
        if (section) section.hidden = false;
        scheduleChannelResubscribe(statusEl);
      });
    } catch (error) {
      console.error("No se pudo iniciar la actualización instantánea de los canales.", error);
      scheduleChannelResubscribe(status);
    }
  }

  async function renderChannelLinks() {
    const section = document.querySelector("#channel-links");
    const status = document.querySelector("#channel-load-status");
    if (!section) return;

    try {
      const settings = await loadPublishedChannelSettings();
      renderChannelSettings(settings);
    } catch (error) {
      console.error("No se pudieron cargar los canales del medio.", error);
      const list = document.querySelector("#channel-link-list");
      if (list) list.replaceChildren();
      if (status) {
        setStatus(status, `No se pudieron cargar los canales: ${error.message}`, true);
        section.hidden = false;
      }
    }
    subscribeToChannels(status);
  }

  function assetUrl(asset) {
    if (!asset) return "";
    // URL pública de Supabase Storage: funciona en cualquier dispositivo
    if (typeof asset.url === "string" && /^https?:\/\//i.test(asset.url)) return asset.url;
    // Si solo hay path pero no URL pública, construirla desde el bucket
    if (typeof asset.path === "string" && asset.path) {
      const client = getCloudClient();
      if (client) {
        try {
          const { data } = client.storage.from(MEDIA_BUCKET).getPublicUrl(asset.path);
          if (data && data.publicUrl) return data.publicUrl;
        } catch (_e) {
          // silencioso
        }
      }
    }
    // Si solo hay nombre, intentar construir la URL por defecto
    if (typeof asset.name === "string" && asset.name) {
      const client = getCloudClient();
      if (client) {
        try {
          const path = asset.name.includes("/") ? asset.name : `noticias-media/${asset.name}`;
          const { data } = client.storage.from(MEDIA_BUCKET).getPublicUrl(path);
          if (data && data.publicUrl) return data.publicUrl;
        } catch (_e) {
          // silencioso
        }
      }
    }
    // Blob local: solo en el dispositivo que subió el archivo
    if (asset.blob instanceof Blob) {
      if (!objectUrls.has(asset.blob)) {
        objectUrls.set(asset.blob, URL.createObjectURL(asset.blob));
      }
      return objectUrls.get(asset.blob);
    }
    return "";
  }

  function articleHref(article) {
    return `article.html?id=${encodeURIComponent(article.id)}`;
  }

  function categorySlug(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("es")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function formatDate(value, options) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("es", options || { day: "numeric", month: "long", year: "numeric" }).format(date);
  }

  function setStatus(element, message, isError) {
    if (!element) return;
    element.textContent = message;
    element.hidden = !message;
    element.classList.toggle("is-error", Boolean(isError));
  }

  function createNewsCard(article) {
    const card = document.createElement("article");
    card.className = "news-card";
    card.dataset.category = categorySlug(article.category);
    card.dataset.categoryStory = "";
    card.dataset.search = `${article.title} ${article.category} ${article.summary || ""}`;

    const href = articleHref(article);
    const mediaLink = document.createElement("a");
    const coverUrl = article.cover ? assetUrl(article.cover) : "";
    mediaLink.className = coverUrl ? "card-image image-link" : "card-image image-placeholder";
    mediaLink.href = href;
    mediaLink.setAttribute("aria-label", `Leer: ${article.title}`);
    if (coverUrl) {
      const image = document.createElement("img");
      image.src = coverUrl;
      image.alt = article.cover.name ? `Foto: ${article.cover.name}` : `Foto de portada: ${article.title}`;
      image.loading = "lazy";
      mediaLink.append(image);
    } else {
      mediaLink.textContent = "Abrir noticia";
    }
    card.append(mediaLink);

    const copy = document.createElement("div");
    copy.className = "card-copy";
    const category = document.createElement("span");
    category.className = "category-label";
    category.textContent = article.category;
    copy.append(category);
    if (article.video) {
      const videoBadge = document.createElement("span");
      videoBadge.className = "editorial-media-badge";
      videoBadge.textContent = "Incluye video";
      copy.append(videoBadge);
    }

    const heading = document.createElement("h3");
    const titleLink = document.createElement("a");
    titleLink.href = href;
    titleLink.textContent = article.title;
    heading.append(titleLink);
    copy.append(heading);

    if (article.summary) {
      const summary = document.createElement("p");
      summary.textContent = article.summary;
      copy.append(summary);
    }

    const time = document.createElement("time");
    time.dateTime = (article.publishedAt || article.updatedAt || "").slice(0, 10);
    time.textContent = formatDate(article.publishedAt || article.updatedAt);
    copy.append(time);
    card.append(copy);
    return card;
  }

  async function renderHomepageArticles() {
    const list = document.querySelector("#local-news-list");
    const status = document.querySelector("#local-news-status");
    if (!list) return;
    if (articlesRefreshInFlight) {
      articlesRefreshQueued = true;
      return;
    }
    articlesRefreshInFlight = true;

    try {
      const articles = await dataStore.articles.list();
      const published = articles
        .filter((article) => article.status === "published")
        .sort((left, right) => (right.publishedAt || right.updatedAt || "").localeCompare(left.publishedAt || left.updatedAt || ""));
      list.replaceChildren(...published.map(createNewsCard));
      window.dispatchEvent(new Event("local-news-updated"));
    } catch (error) {
      console.error("No se pudieron cargar las noticias.", error);
      setStatus(status, `No se pudieron cargar las noticias: ${error.message}`, true);
    } finally {
      articlesRefreshInFlight = false;
      if (articlesRefreshQueued) {
        articlesRefreshQueued = false;
        renderHomepageArticles();
      }
    }
  }

  function refreshLiveArticles() {
    if (articlesRefreshTimer) return;
    articlesRefreshTimer = window.setTimeout(() => {
      articlesRefreshTimer = null;
      renderHomepageArticles();
      renderArticlePage();
      window.dispatchEvent(new Event("editorial-articles-changed"));
    }, 250);
  }

  function scheduleArticlesResubscribe() {
    if (articlesRetryTimer) return;
    articlesRetryTimer = window.setTimeout(() => {
      articlesRetryTimer = null;
      subscribeToArticleChangesLive();
    }, 5000);
  }

  function subscribeToArticleChangesLive() {
    if (articlesSubscription || !dataStore || !dataStore.articles || typeof dataStore.articles.subscribeToChanges !== "function") return;
    try {
      articlesSubscription = dataStore.articles.subscribeToChanges(
        () => refreshLiveArticles(),
        (error) => {
          console.error("No se pudo mantener la actualización instantánea de las noticias; se sigue sondeando.", error);
          const stale = articlesSubscription;
          articlesSubscription = null;
          if (stale && dataStore.unsubscribe) dataStore.unsubscribe(stale);
          scheduleArticlesResubscribe();
        },
      );
    } catch (error) {
      console.error("No se pudo iniciar la actualización instantánea de las noticias; se sigue sondeando.", error);
      scheduleArticlesResubscribe();
    }
  }

  function startLiveArticleUpdates() {
    if (liveArticlesStarted) return;
    liveArticlesStarted = true;
    if (!document.querySelector("#local-news-list, #local-article-view, #article-list")) return;
    subscribeToArticleChangesLive();
    if (articlesPollTimer) window.clearInterval(articlesPollTimer);
    articlesPollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshLiveArticles();
    }, 15000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshLiveArticles();
    });
    window.addEventListener("focus", refreshLiveArticles);
    window.addEventListener("online", () => {
      if (!articlesSubscription) subscribeToArticleChangesLive();
      refreshLiveArticles();
    });
    try {
      const broadcast = new BroadcastChannel("flash-noticioso-news");
      broadcast.onmessage = () => refreshLiveArticles();
    } catch (_error) {
      // Sin BroadcastChannel, el sondeo y Realtime cubren el refresco.
    }
  }

  function appendParagraphs(container, text) {
    text.split(/\r?\n\s*\r?\n/).map((part) => part.trim()).filter(Boolean).forEach((part) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = part.replace(/\r?\n/g, " ");
      container.append(paragraph);
    });
  }

  function createFigure(asset, caption, video) {
    const figure = document.createElement("figure");
    figure.className = video ? "article-video" : "article-figure";
    const media = document.createElement(video ? "video" : "img");
    const url = assetUrl(asset);
    media.src = url;
    if (video) {
      media.controls = true;
      media.preload = "auto";
      media.playsInline = true;
      media.setAttribute("webkit-playsinline", "");
      media.setAttribute("crossorigin", "anonymous");
      media.setAttribute("aria-label", caption);
      media.style.width = "100%";
      media.style.height = "auto";
      media.style.display = "block";
      media.style.margin = "0 auto";
      media.addEventListener("loadedmetadata", () => {
        if (media.duration) {
          media.currentTime = 0;
        }
      });
      media.addEventListener("error", () => {
        media.src = "";
        media.style.display = "none";
        const fig = figure.querySelector("figcaption");
        if (fig) fig.textContent = (caption || "") + " (video no disponible)";
      });
    } else {
      media.alt = caption;
      media.loading = "lazy";
      media.style.width = "100%";
      media.style.height = "auto";
      media.style.display = "block";
      media.style.margin = "0 auto";
      media.setAttribute("crossorigin", "anonymous");
      media.addEventListener("error", () => {
        media.src = "";
        media.style.display = "none";
      });
    }
    figure.append(media);
    if (caption) {
      const figcaption = document.createElement("figcaption");
      figcaption.textContent = caption;
      figure.append(figcaption);
    }
    return figure;
  }

  function renderLocalArticle(container, article) {
    container.replaceChildren();
    const header = document.createElement("header");
    header.className = "article-header";

    const category = document.createElement("span");
    category.className = "category-label";
    category.textContent = article.category;
    header.append(category);

    const title = document.createElement("h1");
    title.textContent = article.title;
    header.append(title);
    if (article.summary) {
      const summary = document.createElement("p");
      summary.className = "article-deck";
      summary.textContent = article.summary;
      header.append(summary);
    }

    const meta = document.createElement("div");
    meta.className = "article-meta";
    const byline = document.createElement("span");
    byline.textContent = `Flash Noticioso · ${article.category}`;
    const published = document.createElement("time");
    const publishedAt = article.publishedAt || article.updatedAt || "";
    published.dateTime = publishedAt.slice(0, 10);
    published.textContent = formatDate(publishedAt);
    meta.append(byline, published);
    header.append(meta);
    container.append(header);

    if (article.cover && assetUrl(article.cover)) {
      container.append(createFigure(article.cover, article.cover.name ? `Foto: ${article.cover.name}` : "", false));
    }

    const layout = document.createElement("div");
    layout.className = "article-layout";
    const body = document.createElement("div");
    body.className = "article-body";
    appendParagraphs(body, article.content || "");
    if (!article.content && article.summary) {
      appendParagraphs(body, article.summary);
    }
    layout.append(body);
    container.append(layout);

    if (article.video && assetUrl(article.video)) {
      container.append(createFigure(article.video, article.video.name ? `Video: ${article.video.name}` : "Video de la noticia", true));
    }

    if (article.gallery && article.gallery.length) {
      const gallery = document.createElement("div");
      gallery.className = "article-gallery";
      article.gallery.forEach((image) => {
        if (assetUrl(image)) gallery.append(createFigure(image, image.name ? `Foto: ${image.name}` : "", false));
      });
      container.append(gallery);
    }

    if (article.source) {
      const source = document.createElement("p");
      source.className = "source-citation";
      const label = document.createElement("strong");
      label.textContent = "Fuente o referencia: ";
      const link = document.createElement("a");
      link.href = article.source;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = article.source;
      source.append(label, link);
      container.append(source);
    }

    const back = document.createElement("a");
    back.className = "text-link";
    back.href = "index.html#recientes";
    back.textContent = "← Volver a las noticias";
    container.append(back);
  }

  async function renderArticlePage() {
    const id = new URLSearchParams(window.location.search).get("id");
    const view = document.querySelector("#local-article-view");
    if (!id || !view) return;

    const sample = document.querySelector("#sample-article");
    const status = document.querySelector("#local-article-status");
    if (sample) sample.hidden = true;
    view.hidden = false;

    try {
      const article = await dataStore.articles.get(id);
      if (!article || article.status !== "published") {
        setStatus(status, "No se encontró una noticia publicada con ese enlace.", true);
        return;
      }
      document.title = `${article.title} | Flash Noticioso`;
      const banner = document.querySelector(".demo-banner");
      if (banner) banner.textContent = "Noticia publicada · Flash Noticioso";
      const categoryTargets = {
        Nacional: "nacional",
        Mundo: "mundo",
        Cultura: "cultura",
        Economía: "economia",
        Deportes: "deportes",
        Tecnología: "tecnologia",
        Opinión: "opinion",
      };
      const breadcrumbSection = document.querySelector("#article-breadcrumb-section");
      const breadcrumbCurrent = document.querySelector("#article-breadcrumb-current");
      if (breadcrumbSection) {
        breadcrumbSection.textContent = article.category;
        breadcrumbSection.href = `index.html#${categoryTargets[article.category] || "recientes"}`;
      }
      if (breadcrumbCurrent) breadcrumbCurrent.textContent = article.title;
      renderLocalArticle(view, article);

      const commentsSection = document.querySelector("#comments-section");
      if (commentsSection) commentsSection.hidden = false;
      if (typeof window.loadComments === "function") {
        window.loadComments(id);
      }
    } catch (error) {
      console.error("No se pudo abrir la noticia local.", error);
      setStatus(status, `No se pudo abrir la noticia local: ${error.message}`, true);
    }
  }

  function makeId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function toAsset(file) {
    return file ? { blob: file, name: file.name, type: file.type } : null;
  }

  function renderCurrentMedia(container, article) {
    container.replaceChildren();
    const heading = document.createElement("strong");
    heading.textContent = "Archivos guardados en esta noticia";
    container.append(heading);
    const items = [];
    if (article.cover) items.push(["Foto de portada", article.cover, false]);
    (article.gallery || []).forEach((image, index) => items.push([`Foto adicional ${index + 1}`, image, false]));
    if (article.video) items.push(["Video", article.video, true]);
    items.forEach(([label, asset, isVideo]) => {
      const row = document.createElement("div");
      row.className = "editorial-media-row";
      const name = document.createElement("span");
      name.textContent = `${label}: ${asset.name || "archivo guardado"}`;
      row.append(name);
      if (isVideo) {
        const video = document.createElement("video");
        video.src = assetUrl(asset);
        video.controls = true;
        video.preload = "metadata";
        if (video.src) row.append(video);
      } else {
        const image = document.createElement("img");
        image.src = assetUrl(asset);
        image.alt = name.textContent;
        if (image.src) row.append(image);
      }
      container.append(row);
    });
    container.hidden = items.length === 0;
  }

  function statusLabel(status) {
    return status === "published" ? "Publicada" : "Borrador";
  }

  async function initializeEditor() {
    const form = document.querySelector("#editor-form");
    if (!form) return;

    const message = document.querySelector("#editor-message");
    const list = document.querySelector("#article-list");
    const empty = document.querySelector("#article-list-empty");
    const cancelButton = document.querySelector("#cancel-edit");
    const currentMedia = document.querySelector("#current-media");
    const formTitle = document.querySelector("#editor-form-title");
    let editingArticle = null;
    let editorSession = null;
    const lockedNote = document.querySelector("#editor-locked");
    const newsPanel = document.querySelector("#editor-news-panel");
    const postsPanel = document.querySelector("#editor-posts-panel");
    const commentsPanel = document.querySelector("#comments-moderation-panel");

    function applyEditorGate(session) {
      editorSession = session;
      const signedIn = Boolean(session && session.user);
      if (newsPanel) newsPanel.hidden = !signedIn;
      if (postsPanel) postsPanel.hidden = !signedIn;
      if (commentsPanel) commentsPanel.hidden = !signedIn;
      if (lockedNote) lockedNote.hidden = signedIn;
    }

    try {
      dataStore.auth.onStateChange(applyEditorGate);
      dataStore.auth.getSession()
        .then(applyEditorGate)
        .catch(() => applyEditorGate(null));
    } catch (_error) {
      applyEditorGate(null);
    }

    const field = (name) => form.elements.namedItem(name);

    async function refreshList() {
      const articles = await dataStore.articles.list();
      articles.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      list.replaceChildren();
      articles.forEach((article) => {
        const item = document.createElement("li");
        item.className = "editorial-post-item";
        const details = document.createElement("div");
        details.className = "editorial-post-details";
        const title = document.createElement("strong");
        title.textContent = article.title;
        const meta = document.createElement("small");
        meta.textContent = `${statusLabel(article.status)} · ${article.category} · ${formatDate(article.updatedAt)}`;
        details.append(title, meta);
        item.append(details);

        const actions = document.createElement("div");
        actions.className = "editorial-post-actions";
        if (article.status === "published") {
          const preview = document.createElement("a");
          preview.className = "text-link";
          preview.href = articleHref(article);
          preview.textContent = "Ver";
          actions.append(preview);
        }
        const edit = document.createElement("button");
        edit.className = "text-link";
        edit.type = "button";
        edit.dataset.action = "edit";
        edit.dataset.id = article.id;
        edit.textContent = "Editar";
        const remove = document.createElement("button");
        remove.className = "text-link editorial-delete";
        remove.type = "button";
        remove.dataset.action = "delete";
        remove.dataset.id = article.id;
        remove.textContent = "Eliminar";
        actions.append(edit, remove);
        item.append(actions);
        list.append(item);
      });
      empty.hidden = articles.length > 0;
    }

    function resetEditor() {
      form.reset();
      editingArticle = null;
      currentMedia.replaceChildren();
      currentMedia.hidden = true;
      cancelButton.hidden = true;
      formTitle.textContent = "Nueva noticia";
    }

    async function editArticle(id) {
      const article = await dataStore.articles.get(id);
      if (!article) {
        setStatus(message, "Esta noticia ya no existe en la nube ni en este dispositivo.", true);
        return;
      }
      editingArticle = article;
      field("title").value = article.title;
      field("category").value = article.category;
      field("summary").value = article.summary || "";
      field("content").value = article.content || "";
      field("source").value = article.source || "";
      field("cover").value = "";
      field("gallery").value = "";
      field("video").value = "";
      renderCurrentMedia(currentMedia, article);
      cancelButton.hidden = false;
      formTitle.textContent = "Editar noticia";
      setStatus(message, `Editando: ${article.title}`, false);
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      field("title").focus();
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!editorSession) {
        setStatus(message, "Inicia sesión con tu usuario editorial para crear o publicar noticias.", true);
        return;
      }
      const intent = event.submitter ? event.submitter.value : "draft";
      const title = field("title").value.trim();
      const category = field("category").value;
      const source = field("source").value.trim();
      let normalizedSource = "";
      if (source) {
        try {
          const parsedSource = new URL(source);
          if (!["http:", "https:"].includes(parsedSource.protocol)) throw new Error("protocol");
          normalizedSource = parsedSource.href;
        } catch {
          setStatus(message, "La fuente debe ser una dirección web válida que empiece con http:// o https://.", true);
          field("source").focus();
          return;
        }
      }

      const coverFile = field("cover").files[0] || null;
      const videoFile = field("video").files[0] || null;
      const galleryFiles = Array.from(field("gallery").files);
      if ((coverFile && !coverFile.type.startsWith("image/")) ||
          galleryFiles.some((file) => !file.type.startsWith("image/")) ||
          (videoFile && !videoFile.type.startsWith("video/"))) {
        setStatus(message, "Revisa los archivos: la portada y la galería deben ser imágenes; el video debe ser un archivo de video.", true);
        return;
      }

      const now = new Date().toISOString();
      const status = intent === "publish" ? "published" : "draft";
      const article = {
        id: editingArticle ? editingArticle.id : makeId(),
        title,
        category,
        summary: field("summary").value.trim(),
        content: field("content").value.trim(),
        source: normalizedSource,
        status,
        createdAt: editingArticle ? editingArticle.createdAt : now,
        updatedAt: now,
        publishedAt: status === "published"
          ? (editingArticle && editingArticle.publishedAt ? editingArticle.publishedAt : now)
          : (editingArticle ? editingArticle.publishedAt || "" : ""),
        cover: coverFile ? toAsset(coverFile) : (editingArticle && editingArticle.cover) || null,
        gallery: (editingArticle && editingArticle.gallery ? editingArticle.gallery : []).concat(galleryFiles.map(toAsset)),
        video: videoFile ? toAsset(videoFile) : (editingArticle && editingArticle.video) || null,
      };

      try {
        await dataStore.articles.save(article);
        resetEditor();
        await refreshList();
        setStatus(message, status === "published"
          ? "Noticia publicada. Ya aparece en la portada y se actualiza en vivo en las demás pestañas y dispositivos."
          : "Borrador guardado. Aún no aparece en la portada.", false);
        message.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (error) {
        console.error("No se pudo guardar la noticia local.", error);
        setStatus(message, `No se pudo guardar la noticia: ${error.message}`, true);
        message.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    cancelButton.addEventListener("click", () => {
      resetEditor();
      setStatus(message, "Edición cancelada.", false);
    });

    const sendBoletinButton = document.querySelector("#send-boletin");
    if (sendBoletinButton) {
      sendBoletinButton.addEventListener("click", async () => {
        if (!editorSession) {
          setStatus(message, "Inicia sesión con tu usuario editorial para enviar el boletín.", true);
          message.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
        sendBoletinButton.disabled = true;
        setStatus(message, "Enviando boletín a los suscriptores…", false);
        try {
          const result = await dataStore.newsletter.send();
          const sent = result && typeof result.sent === "number" ? result.sent : 0;
          const failed = result && typeof result.failed === "number" ? result.failed : 0;
          setStatus(message, `Boletín enviado: ${sent} suscriptor${sent === 1 ? "" : "es"}${failed ? ` (${failed} con error)` : ""}.`, failed === 0);
          if (failed > 0) setStatus(message, `Boletín enviado a ${sent} suscriptores; ${failed} correos fallaron.`, true);
        } catch (error) {
          console.error("No se pudo enviar el boletín.", error);
          setStatus(message, error.message, true);
        } finally {
          sendBoletinButton.disabled = false;
          message.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }

    list.addEventListener("click", async (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      try {
        if (button.dataset.action === "edit") {
          await editArticle(button.dataset.id);
        } else if (button.dataset.action === "delete") {
          const article = await dataStore.articles.get(button.dataset.id);
          if (!article || !window.confirm(`¿Eliminar “${article.title}”?`)) return;
          await dataStore.articles.remove(article.id);
          if (editingArticle && editingArticle.id === article.id) resetEditor();
          await refreshList();
          setStatus(message, "Noticia eliminada.", false);
        }
      } catch (error) {
        console.error("No se pudo completar la acción editorial.", error);
        setStatus(message, `No se pudo completar la acción: ${error.message}`, true);
      }
    });

    window.addEventListener("editorial-articles-changed", () => {
      refreshList().catch((error) => console.error("No se pudo refrescar la lista editorial en vivo.", error));
    });

    try {
      await refreshList();
    } catch (error) {
      console.error("No se pudo cargar el área editorial local.", error);
      setStatus(message, `No se pudo cargar el área editorial local: ${error.message}`, true);
    }
  }

  function initializeChannelSettings() {
    const form = document.querySelector("#channels-form");
    if (!form) return;

    const message = document.querySelector("#channel-message");
    const exportButton = form.querySelector("#export-channels");
    const loginForm = document.querySelector("#editor-auth-form");
    const authMessage = document.querySelector("#editor-auth-message");
    const logoutButton = document.querySelector("#editor-logout");
    const field = (name) => form.elements.namedItem(name);
    const loginField = (name) => loginForm.elements.namedItem(name);
    let isDirty = false;
    let session = null;
    form.noValidate = true;

    const updateAuthState = (nextSession) => {
      session = nextSession;
      const signedIn = Boolean(session && session.user);
      if (loginForm) loginForm.hidden = signedIn;
      if (logoutButton) logoutButton.hidden = !signedIn;
      setStatus(
        authMessage,
        signedIn
          ? `Sesión iniciada como ${session.user.email}.`
          : "Inicia sesión con tu usuario editorial para guardar cambios compartidos.",
        false,
      );
    };

    const readFormSettings = () => {
      const source = {
        invite: field("invite").value.trim(),
        other_label: field("other_label").value.trim(),
      };
      channelUrlFields.forEach((name) => {
        source[name] = field(name).value.trim();
      });
      return normalizeChannelSettings(source);
    };

    if (loginForm) {
      loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submitButton = loginForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        try {
          const nextSession = await dataStore.auth.signIn(
            loginField("email").value.trim(),
            loginField("password").value,
          );
          loginField("password").value = "";
          updateAuthState(nextSession);
        } catch (error) {
          setStatus(authMessage, error.message, true);
        } finally {
          submitButton.disabled = false;
        }
      });
    }

    if (logoutButton) {
      logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;
        try {
          await dataStore.auth.signOut();
          updateAuthState(null);
        } catch (error) {
          setStatus(authMessage, error.message, true);
        } finally {
          logoutButton.disabled = false;
        }
      });
    }

    setStatus(authMessage, "Comprobando la sesión editorial…", false);
    try {
      dataStore.auth.onStateChange(updateAuthState);
      dataStore.auth.getSession()
        .then(updateAuthState)
        .catch((error) => setStatus(authMessage, error.message, true));
    } catch (error) {
      setStatus(authMessage, error.message, true);
    }

    const showValidationError = (error) => {
      setStatus(message, error.message, true);
      if (error.fieldName) field(error.fieldName).focus();
    };

    const populateForm = (settings) => {
      ["invite", "other_label"].concat(channelUrlFields).forEach((name) => {
        field(name).value = settings[name] || "";
      });
    };

    form.addEventListener("input", () => {
      isDirty = true;
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      isDirty = true;
      if (!session) {
        setStatus(message, "Inicia sesión con tu usuario editorial para publicar los canales.", true);
        return;
      }

      let settings;
      try {
        settings = readFormSettings();
      } catch (error) {
        showValidationError(error);
        return;
      }

      try {
        await dataStore.channels.savePublished(settings);
        setStatus(message, "Canales guardados y publicados para todos los visitantes.", false);
      } catch (error) {
        console.error("No se pudieron guardar los canales del medio.", error);
        setStatus(message, `No se pudieron guardar los canales: ${error.message}`, true);
      }
    });

    if (exportButton) {
      exportButton.addEventListener("click", async () => {
        isDirty = true;
        let settings;
        try {
          settings = readFormSettings();
        } catch (error) {
          showValidationError(error);
          return;
        }

        try {
          const blob = new Blob([`${JSON.stringify(settings, null, 2)}\n`], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const download = document.createElement("a");
          download.href = url;
          download.download = "channels.json";
          download.hidden = true;
          document.body.append(download);
          download.click();
          download.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          setStatus(message, "Respaldo JSON descargado. Para publicar cambios, usa Guardar canales con tu sesión editorial.", false);
        } catch (error) {
          console.error("No se pudo exportar la configuración de los canales.", error);
          setStatus(message, `No se pudo exportar channels.json: ${error.message}`, true);
        }
      });
    }

    const reportLoadError = (error) => {
      console.error("No se pudo cargar la configuración de los canales.", error);
      if (!isDirty) setStatus(message, `No se pudo cargar la configuración: ${error.message}`, true);
    };

    let draft = null;
    try {
      draft = dataStore.channels.readDraft();
    } catch (error) {
      console.error("No se pudo leer el borrador local de canales.", error);
    }

    dataStore.channels.readPublished()
      .then((publishedSettings) => {
        if (!isDirty && publishedSettings) {
          populateForm(normalizeChannelSettings(publishedSettings));
        } else if (!isDirty && draft) {
          populateForm(normalizeChannelSettings(draft));
        }
      })
      .catch((error) => {
        if (!isDirty && draft) {
          try {
            populateForm(normalizeChannelSettings(draft));
          } catch (draftError) {
            console.error("El borrador local de canales no es válido.", draftError);
          }
        }
        reportLoadError(error);
      });
  }

  renderHomepageArticles();
  renderArticlePage();
  renderChannelLinks();
  initializeEditor();
  initializeChannelSettings();
  initializeCommentsModeration();
  startLiveArticleUpdates();
})();

function initializeCommentsModeration() {
  const panel = document.querySelector("#comments-moderation-panel");
  if (!panel) return;

  const list = panel.querySelector("#comments-moderation-list");
  const empty = panel.querySelector("#comments-moderation-empty");
  const status = panel.querySelector("#comments-moderation-status");
  if (!list || !empty || !status) return;

  function formatDate(iso) {
    const date = new Date(iso);
    return new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
  }

  function renderCommentItem(comment) {
    const li = document.createElement("li");
    li.className = "comment-moderation-item";
    li.dataset.id = comment.id;
    li.dataset.approved = comment.aprobado;

    const header = document.createElement("div");
    header.className = "comment-moderation-header";
    const autor = document.createElement("strong");
    autor.className = "comment-autor";
    autor.textContent = comment.autor;
    const meta = document.createElement("span");
    meta.className = "comment-meta";
    meta.textContent = `${formatDate(comment.creado_en)} · ${comment.noticia_id?.slice(0, 8)}…`;
    header.append(autor, meta);

    const contenido = document.createElement("p");
    contenido.className = "comment-contenido";
    contenido.textContent = comment.contenido;

    const actions = document.createElement("div");
    actions.className = "comment-moderation-actions";

    if (!comment.aprobado) {
      const approveBtn = document.createElement("button");
      approveBtn.type = "button";
      approveBtn.className = "button button-publish";
      approveBtn.textContent = "Aprobar";
      approveBtn.addEventListener("click", () => moderateComment(comment.id, true, approveBtn));
      actions.append(approveBtn);
    } else {
      const unapproveBtn = document.createElement("button");
      unapproveBtn.type = "button";
      unapproveBtn.className = "button button-draft";
      unapproveBtn.textContent = "Desaprobar";
      unapproveBtn.addEventListener("click", () => moderateComment(comment.id, false, unapproveBtn));
      actions.append(unapproveBtn);
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "button button-draft comment-delete";
    deleteBtn.textContent = "Eliminar";
    deleteBtn.addEventListener("click", () => deleteComment(comment.id, deleteBtn));
    actions.append(deleteBtn);

    li.append(header, contenido, actions);
    return li;
  }

  async function loadComments() {
    status.textContent = "Cargando comentarios…";
    try {
      const { data, error } = await dataStore.client
        .from("comentarios")
        .select("*")
        .order("creado_en", { ascending: false })
        .limit(200);
      if (error) throw error;
      list.replaceChildren(...(data || []).map(renderCommentItem));
      empty.hidden = (data || []).length > 0;
      status.textContent = "";
    } catch (error) {
      console.error("No se pudieron cargar los comentarios:", error);
      status.textContent = `Error: ${error.message}`;
    }
  }

  async function moderateComment(id, aprobado, button) {
    button.disabled = true;
    try {
      const { error } = await dataStore.client.from("comentarios").update({ aprobado }).eq("id", id);
      if (error) throw error;
      await loadComments();
    } catch (error) {
      status.textContent = `Error: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  }

  async function deleteComment(id, button) {
    if (!window.confirm("¿Eliminar este comentario permanentemente?")) return;
    button.disabled = true;
    try {
      const { error } = await dataStore.client.from("comentarios").delete().eq("id", id);
      if (error) throw error;
      await loadComments();
    } catch (error) {
      status.textContent = `Error: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  }

  loadComments();
}
