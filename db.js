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

  // Bucket público de Supabase Storage donde viven las fotos y videos de
  // las noticias. Sin bucket, esos archivos solo existirían en el navegador
  // que los subió; en la columna jsonb solo cabe guardar la URL pública.
  const MEDIA_BUCKET = "noticias-media";

  function sanitizeAsset(asset) {
    if (!asset || typeof asset !== "object") return null;
    return {
      name: asset.name || "",
      type: asset.type || "",
      url: typeof asset.url === "string" && /^https?:\/\//i.test(asset.url) ? asset.url : null,
      path: asset.path || null,
    };
  }

  // Prepara un activo (foto o video) para la nube. Los Blob/File no son
  // JSON: se suben al bucket y en la nube queda la URL pública. Si el
  // activo ya viene de la nube (tiene URL y no Blob), se conserva tal cual.
  async function uploadAssetForCloud(articleId, asset, kind, index) {
    if (!asset || typeof asset !== "object") return null;
    if (!(asset.blob instanceof Blob)) return sanitizeAsset(asset);

    const client = getCloudClient();
    const safeName = String(asset.name || `${kind}-${index}`).replace(/[^\w.\-]+/g, "-") || `${kind}-${index}`;
    const path = `${articleId}/${Date.now()}-${kind}${index}-${safeName}`;
    const { error } = await client.storage.from(MEDIA_BUCKET).upload(path, asset.blob, {
      contentType: asset.type || asset.blob.type || undefined,
      upsert: true,
    });
    if (error) {
      throw new Error(
        `No se pudo subir el archivo "${asset.name || kind}" a Supabase Storage: ${error.message}. `
        + `Verifica que exista el bucket "${MEDIA_BUCKET}" ejecutando supabase-schema.sql en Supabase → SQL Editor.`,
      );
    }
    const { data } = client.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    return {
      name: asset.name || "",
      type: asset.type || asset.blob.type || "",
      url: data ? data.publicUrl : null,
      path,
    };
  }

  async function sanitizeArticleForCloud(article) {
    const [cover, video, gallery] = await Promise.all([
      uploadAssetForCloud(article.id, article.cover, "cover", 0),
      uploadAssetForCloud(article.id, article.video, "video", 0),
      Promise.all(
        (Array.isArray(article.gallery) ? article.gallery : [])
          .map((item, index) => uploadAssetForCloud(article.id, item, "gallery", index)),
      ),
    ]);
    const { cover: _cover, video: _video, gallery: _gallery, ...rest } = article;
    return { ...rest, cover, video, gallery: gallery.filter(Boolean) };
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

  async function readCachedArticles() {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = database.transaction("articles", "readonly").objectStore("articles").getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error("No se pudo leer el caché local."));
    });
  }

  async function deleteCachedArticle(id) {
    try {
      const database = await openDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction("articles", "readwrite");
        transaction.objectStore("articles").delete(id);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    } catch (_error) {
      // El caché es solo una copia local; no bloquear la operación principal.
    }
  }

  // Registro de noticias borradas desde este navegador. Evita que una copia
  // vieja en el caché vuelva a subirse a la nube ("resucitar") después de
  // haber sido eliminada.
  const deletedStorageKey = `${databaseName}:deleted`;

  function readDeletedIds() {
    try {
      const value = window.localStorage.getItem(deletedStorageKey);
      const parsed = value ? JSON.parse(value) : [];
      return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
    } catch (_error) {
      return new Set();
    }
  }

  function writeDeletedIds(ids) {
    try {
      window.localStorage.setItem(deletedStorageKey, JSON.stringify(Array.from(ids).slice(-500)));
    } catch (_error) {
      // Sin almacenamiento local, el registro simplemente no persiste.
    }
  }

  function rememberDeletedId(id) {
    const ids = readDeletedIds();
    ids.add(id);
    writeDeletedIds(ids);
  }

  function forgetDeletedId(id) {
    const ids = readDeletedIds();
    if (ids.delete(id)) writeDeletedIds(ids);
  }

  let lastSyncAttemptAt = 0;
  let syncInFlight = false;

  // Rescata noticias que solo existen en este navegador (publicadas con una
  // versión anterior o mientras la nube fallaba): las sube a Supabase, con
  // sus fotos y videos, una vez por intento. Lo que no se pueda subir se
  // devuelve para seguir mostrándolo localmente y reintentar después.
  async function syncPendingArticles(pending) {
    if (!pending.length || syncInFlight) return pending;
    if (Date.now() - lastSyncAttemptAt < 60000) return pending;
    syncInFlight = true;
    lastSyncAttemptAt = Date.now();
    const stillPending = [];
    try {
      for (const article of pending) {
        try {
          await saveArticle(article);
        } catch (error) {
          console.warn(`Sincronización pendiente: no se pudo subir "${article.title || article.id}" a Supabase:`, error.message);
          stillPending.push(article);
        }
      }
      return stillPending;
    } finally {
      syncInFlight = false;
    }
  }

  async function listArticles() {
    try {
      const { data, error } = await getCloudClient()
        .from("noticias")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      const rows = Array.isArray(data) ? data.map((row) => row.data || row) : [];
      let cached = [];
      try {
        cached = await readCachedArticles();
      } catch (_cacheError) {
        // La lista de la nube sigue válida aunque el caché local no esté disponible.
      }
      if (!cached.length) return rows;

      const cachedById = new Map(cached.map((item) => [item.id, item]));
      rows.forEach((article) => {
        const local = cachedById.get(article.id);
        if (!local) return;
        // No reemplazar una URL pública de Supabase Storage con un blob local:
        // el blob solo existe en el dispositivo que subió el archivo.
        if (article.cover && article.cover.url) return;
        if (!article.cover && local.cover && local.cover.blob instanceof Blob) article.cover = local.cover;
        if (article.video && article.video.url) return;
        if (!article.video && local.video && local.video.blob instanceof Blob) article.video = local.video;
        if (Array.isArray(local.gallery) && local.gallery.length && Array.isArray(article.gallery)) {
          const localBlobs = local.gallery.map((item) => (item && item.blob instanceof Blob ? item.blob : null));
          article.gallery = article.gallery.map((item, index) => {
            if (item && item.url) return item;
            return localBlobs[index] ? { ...item, blob: localBlobs[index] } : item;
          });
        }
      });

      // Noticias que solo existen en este navegador (p. ej. publicadas desde
      // el teléfono antes de que la nube funcionara): subirlas ahora. Las
      // borradas desde aquí no resucitan: se limpian del caché.
      const deletedIds = readDeletedIds();
      const cloudIds = new Set(rows.map((article) => article.id));
      const pending = [];
      cached.forEach((item) => {
        if (deletedIds.has(item.id)) {
          deleteCachedArticle(item.id);
        } else if (!cloudIds.has(item.id)) {
          pending.push(item);
        }
      });
      // Incluye también las que acaban de sincronizarse: ya están en la nube
      // y deben verse de inmediato, sin esperar al próximo sondeo.
      await syncPendingArticles(pending);
      return rows.concat(pending);
    } catch (cloudError) {
      console.warn("Leyendo noticias desde caché local:", cloudError.message);
      return readCachedArticles();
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
            // No reemplazar URLs públicas de Supabase Storage con blobs locales
            if (article.cover && article.cover.url) {
              // mantener la URL pública
            } else if (!article.cover && local.cover && local.cover.blob instanceof Blob) {
              article.cover = local.cover;
            }
            if (article.video && article.video.url) {
              // mantener la URL pública
            } else if (!article.video && local.video && local.video.blob instanceof Blob) {
              article.video = local.video;
            }
            if (Array.isArray(local.gallery) && Array.isArray(article.gallery)) {
              article.gallery = article.gallery.map((item, index) => {
                if (item && item.url) return item;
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
    const local = await new Promise((resolve, reject) => {
      const request = database.transaction("articles", "readonly").objectStore("articles").get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("No se pudo abrir esta noticia."));
    });
    if (local && !readDeletedIds().has(local.id)) {
      // Solo estaba en este navegador: subirla a la nube en segundo plano.
      syncPendingArticles([local]).catch(() => {});
    }
    return local;
  }

  async function saveArticle(article) {
    const session = await getAuthSession();
    if (!session) {
      throw new Error("Inicia sesión con tu usuario editorial antes de guardar noticias.");
    }

    const payload = {
      id: article.id,
      data: await sanitizeArticleForCloud(article),
      created_at: article.createdAt || article.created_at || new Date().toISOString(),
    };

    const { data, error } = await getCloudClient()
      .from("noticias")
      .upsert(payload, { onConflict: "id" })
      .select()
      .maybeSingle();

    if (error) {
      let detail = error.message;
      if (error.code === "PGRST205") {
        detail += " Falta la tabla noticias: ejecuta supabase-schema.sql en Supabase → SQL Editor.";
      } else if (error.code === "22P02") {
        detail += " La tabla noticias todavía tiene el id como número: ejecuta supabase-schema.sql en Supabase → SQL Editor para corregirlo.";
      }
      throw new Error(`No se pudo guardar la noticia en Supabase: ${detail}`);
    }

    forgetDeletedId(article.id);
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
    const session = await getAuthSession();
    if (!session) {
      throw new Error("Inicia sesión con tu usuario editorial antes de borrar noticias.");
    }

    const { error } = await getCloudClient()
      .from("noticias")
      .delete()
      .eq("id", id);

    if (error) {
      throw new Error(`No se pudo borrar la noticia en Supabase: ${error.message}`);
    }

    rememberDeletedId(id);
    await deleteCachedArticle(id);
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

  async function subscribeNewsletter(email) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error("Escribe un correo electrónico válido para suscribirte.");
    }
    const { error } = await getCloudClient()
      .from("boletin_suscriptores")
      .insert({ email: normalized });
    if (error) {
      if (error.code === "23505") {
        const duplicate = new Error("Este correo ya está suscrito al boletín.");
        duplicate.code = "already-subscribed";
        throw duplicate;
      }
      throw new Error(`No se pudo guardar la suscripción: ${error.message}`);
    }
    return true;
  }

  async function sendNewsletter() {
    const { data, error } = await getCloudClient().functions.invoke("enviar-boletin", { body: {} });
    if (error) {
      throw new Error(`No se pudo enviar el boletín: ${error.message}. Verifica que la función enviar-boletin esté desplegada y los secretos RESEND_API_KEY, BOLETIN_FROM y SITE_URL estén configurados en Supabase.`);
    }
    return data;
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
    newsletter: Object.freeze({
      subscribe: subscribeNewsletter,
      send: sendNewsletter,
    }),
    client: getCloudClient(),
    channels: Object.freeze({
      readPublished: readPublishedChannels,
      readDraft: readChannelDraft,
      savePublished: savePublishedChannels,
      subscribeToChanges: subscribeToChannelChanges,
    }),
  });
})();