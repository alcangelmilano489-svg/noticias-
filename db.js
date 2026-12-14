"use strict";

(() => {
  const databaseName = "flash-noticioso-local";
  const databaseVersion = 1;
  let databasePromise;
  const supabaseConfig = window.FlashNoticiosoSupabaseConfig;
  const cloudClient = window.supabase && typeof window.supabase.createClient === "function"
    && supabaseConfig && supabaseConfig.url && supabaseConfig.publicKey
    ? window.supabase.createClient(supabaseConfig.url, supabaseConfig.publicKey)
    : null;

  function getCloudClient() {
    if (!cloudClient) {
      throw new Error("No se pudo iniciar Supabase. Verifica la conexión y la configuración pública del proyecto.");
    }
    return cloudClient;
  }

  let articlesBroadcastChannel = null;
  try {
    articlesBroadcastChannel = typeof BroadcastChannel === "function"
      ? new BroadcastChannel("flash-noticioso-news")
      : null;
  } catch (_error) {
    articlesBroadcastChannel = null;
  }

  function notifyArticlesChanged() {
    try {
      if (articlesBroadcastChannel) {
        articlesBroadcastChannel.postMessage({ type: "articles-changed", at: Date.now() });
      }
    } catch (_error) {
      // BroadcastChannel no disponible (p. ej. file://): el polling cubre el refresco.
    }
  }

  function sanitizeAsset(asset) {
    if (!asset || typeof asset !== "object") return null;
    return { name: asset.name || "", type: asset.type || "" };
  }

  // Los Blob/File no son JSON: al guardarlos en la columna jsonb se perderían.
  // Hacia la nube solo van metadatos; el archivo se conserva en el caché local.
  function sanitizeArticleForCloud(article) {
    return {
      ...article,
      cover: sanitizeAsset(article.cover),
      video: sanitizeAsset(article.video),
      gallery: Array.isArray(article.gallery)
        ? article.gallery.map(sanitizeAsset).filter(Boolean)
        : [],
    };
  }

  function openDatabase() {
    if (!window.indexedDB) {
      return Promise.reject(new Error("Este navegador no permite guardar noticias localmente."));
    }

    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = window.indexedDB.open(databaseName, databaseVersion);

        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains("articles")) {
            database.createObjectStore("articles", { keyPath: "id" });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("No se pudo abrir el almacenamiento local."));
        request.onblocked = () => reject(new Error("Cierra otras pestañas del sitio y vuelve a intentarlo."));
      });
    }

    return databasePromise;
  }

  async function listArticles() {
    try {
      const { data, error } = await getCloudClient()
        .from("noticias")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      const rows = Array.isArray(data) ? data.map((row) => row.data || row) : [];
      try {
        const database = await openDatabase();
        const cached = await new Promise((resolve, reject) => {
          const request = database.transaction("articles", "readonly").objectStore("articles").getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error || new Error("No se pudo leer el caché local."));
        });
        const cachedById = new Map((cached || []).map((item) => [item.id, item]));
        rows.forEach((article) => {
          const local = cachedById.get(article.id);
          if (!local) return;
          if ((!article.cover || !article.cover.blob) && local.cover && local.cover.blob instanceof Blob) article.cover = local.cover;
          if ((!article.video || !article.video.blob) && local.video && local.video.blob instanceof Blob) article.video = local.video;
          if (Array.isArray(local.gallery) && local.gallery.length && Array.isArray(article.gallery)) {
            const localBlobs = local.gallery.map((item) => (item && item.blob instanceof Blob ? item.blob : null));
            article.gallery = article.gallery.map((item, index) => (
              localBlobs[index] ? { ...item, blob: localBlobs[index] } : item
            ));
          }
        });
      } catch (_cacheError) {
        // La lista de la nube sigue válida aunque el caché local no esté disponible.
      }
      return rows;
    } catch (cloudError) {
      console.warn("Leyendo noticias desde caché local:", cloudError.message);
      const database = await openDatabase();
      return new Promise((resolve, reject) => {
        const request = database.transaction("articles", "readonly").objectStore("articles").getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("No se pudieron leer las noticias guardadas."));
      });
    }
  }

  async function getArticle(id) {
    try {
      const { data, error } = await getCloudClient()
        .from("noticias")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      if (data) {
        const article = data.data || data;
        try {
          const database = await openDatabase();
          const local = await new Promise((resolve, reject) => {
            const request = database.transaction("articles", "readonly").objectStore("articles").get(article.id);
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error || new Error("No se pudo leer el caché local."));
          });
          if (local) {
            if ((!article.cover || !article.cover.blob) && local.cover && local.cover.blob instanceof Blob) article.cover = local.cover;
            if ((!article.video || !article.video.blob) && local.video && local.video.blob instanceof Blob) article.video = local.video;
            if (Array.isArray(local.gallery) && Array.isArray(article.gallery)) {
              article.gallery = article.gallery.map((item, index) => {
                const localItem = local.gallery[index];
                return localItem && localItem.blob instanceof Blob ? { ...item, blob: localItem.blob } : item;
              });
            }
          }
        } catch (_cacheError) {
          // La noticia de la nube sigue válida sin los archivos locales.
        }
        return article;
      }
    } catch (cloudError) {
      console.warn("Buscando noticia en caché local:", cloudError.message);
    }

    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction("articles", "readonly").objectStore("articles").get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("No se pudo abrir esta noticia."));
    });
  }

  async function saveArticle(article) {
    const payload = {
      id: article.id,
      data: sanitizeArticleForCloud(article),
      created_at: article.createdAt || article.created_at || new Date().toISOString(),
    };

    const { data, error } = await getCloudClient()
      .from("noticias")
      .upsert(payload, { onConflict: "id" })
      .select()
      .maybeSingle();

    if (error) {
      throw new Error(`No se pudo guardar la noticia en Supabase: ${error.message}`);
    }

    const saved = article;

    try {
      const database = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("articles", "readwrite");
        transaction.objectStore("articles").put(saved);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch (_cacheError) {
      // Si falla el caché local, la noticia ya quedó en Supabase.
    }

    notifyArticlesChanged();
    return saved;
  }

  async function removeArticle(id) {
    const { error } = await getCloudClient()
      .from("noticias")
      .delete()
      .eq("id", id);

    if (error) {
      throw new Error(`No se pudo borrar la noticia en Supabase: ${error.message}`);
    }

    try {
      const database = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("articles", "readwrite");
        transaction.objectStore("articles").delete(id);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch (_cacheError) {
      // Si falla el borrado local, ya se eliminó en Supabase.
    }
    notifyArticlesChanged();
  }

  function readChannelDraft() {
    try {
      const value = window.localStorage.getItem(`${databaseName}:channels`);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      throw new Error(`No se pudo leer la configuración local de canales: ${error.message}`);
    }
  }

  async function readPublishedChannels() {
    const { data, error } = await getCloudClient()
      .from("site_channels")
      .select("settings")
      .eq("id", "main")
      .maybeSingle();
    if (error) {
      const detail = error.code === "PGRST205"
        ? "Falta crear la tabla site_channels. Ejecuta supabase-schema.sql en Supabase → SQL Editor."
        : error.message;
      throw new Error(`No se pudieron leer los canales de Supabase: ${detail}`);
    }
    return data ? data.settings : null;
  }

  async function savePublishedChannels(settings) {
    const client = getCloudClient();
    const { data, error: sessionError } = await client.auth.getSession();
    if (sessionError) {
      throw new Error(`No se pudo comprobar la sesión editorial: ${sessionError.message}`);
    }
    if (!data.session) {
      throw new Error("Inicia sesión en el panel editorial antes de guardar canales.");
    }

    const { error } = await client
      .from("site_channels")
      .upsert(
        { id: "main", settings, updated_at: new Date().toISOString() },
        { onConflict: "id" },
      );
    if (error) {
      const detail = error.code === "42501"
        ? "Supabase rechazó el guardado por seguridad. Verifica que tu UUID esté autorizado en site_channel_editors."
        : error.message;
      throw new Error(`No se pudieron publicar los canales: ${detail}`);
    }
  }

  async function signIn(email, password) {
    const { data, error } = await getCloudClient().auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(`No se pudo iniciar sesión: ${error.message}`);
    }
    return data.session;
  }

  async function signOut() {
    const { error } = await getCloudClient().auth.signOut();
    if (error) {
      throw new Error(`No se pudo cerrar la sesión: ${error.message}`);
    }
  }

  async function getAuthSession() {
    const { data, error } = await getCloudClient().auth.getSession();
    if (error) {
      throw new Error(`No se pudo comprobar la sesión editorial: ${error.message}`);
    }
    return data.session;
  }

  function onAuthStateChange(callback) {
    return getCloudClient().auth.onAuthStateChange((_event, session) => callback(session));
  }

  function subscribeToChannelChanges(callback, onError) {
    return getCloudClient()
      .channel("flash-noticioso-site-channels")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "site_channels",
        filter: "id=eq.main",
      }, (payload) => callback(payload.new ? payload.new.settings : null))
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          const connectionError = error || new Error(`La suscripción de canales terminó con el estado ${status}.`);
          if (onError) onError(connectionError);
          else console.error("No se pudo activar la actualización instantánea de los canales.", connectionError);
        }
      });
  }

  function subscribeToArticleChanges(callback, onError) {
    return getCloudClient()
      .channel("flash-noticioso-noticias")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "noticias",
      }, (payload) => callback(payload))
      .subscribe((status, error) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          const connectionError = error || new Error(`La suscripción de noticias terminó con el estado ${status}.`);
          if (onError) onError(connectionError);
          else console.error("No se pudo activar la actualización instantánea de las noticias.", connectionError);
        }
      });
  }

  async function unsubscribeChannel(channel) {
    if (!channel || !cloudClient) return;
    try {
      await cloudClient.removeChannel(channel);
    } catch (_error) {
      // El canal ya no existe en el cliente; la nueva suscripción puede crearlo de nuevo.
    }
  }

  window.FlashNoticiosoDB = Object.freeze({
    unsubscribe: unsubscribeChannel,
    articles: Object.freeze({
      list: listArticles,
      get: getArticle,
      save: saveArticle,
      remove: removeArticle,
      subscribeToChanges: subscribeToArticleChanges,
    }),
    auth: Object.freeze({
      getSession: getAuthSession,
      onStateChange: onAuthStateChange,
      signIn,
      signOut,
    }),
    channels: Object.freeze({
      readPublished: readPublishedChannels,
      readDraft: readChannelDraft,
      savePublished: savePublishedChannels,
      subscribeToChanges: subscribeToChannelChanges,
    }),
  });
})();