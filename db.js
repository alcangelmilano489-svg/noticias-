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
      return Array.isArray(data) ? data : [];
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
      if (data) return data;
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
      ...article,
      created_at: article.created_at || new Date().toISOString(),
    };

    const { data, error } = await getCloudClient()
      .from("noticias")
      .upsert(payload, { onConflict: "id" })
      .select()
      .maybeSingle();

    if (error) {
      throw new Error(`No se pudo guardar la noticia en Supabase: ${error.message}`);
    }

    const saved = data || payload;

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

  window.FlashNoticiosoDB = Object.freeze({
    articles: Object.freeze({
      list: listArticles,
      get: getArticle,
      save: saveArticle,
      remove: removeArticle,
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