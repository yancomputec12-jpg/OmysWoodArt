// Supabase client initialization
// Lee la config de window.SUPABASE_CONFIG (definida en config.js).
// Si falta config.js o la librería no cargó, exporta un cliente "offline"
// para que el resto del sitio siga funcionando (cuestionario, carrito, etc.).
const config = window.SUPABASE_CONFIG || { url: '', anonKey: '' };

export const isConfigured = Boolean(
  config.url &&
  config.anonKey &&
  !config.url.includes('TU_PROYECTO') &&
  window.supabase &&
  typeof window.supabase.createClient === 'function'
);

const NOT_CONFIGURED = new Error('Supabase no está configurado (falta config.js)');

function createOfflineClient() {
  const result = { data: null, error: NOT_CONFIGURED, count: null };
  // Constructor de consultas encadenable que siempre resuelve con error
  const query = new Proxy(function () {}, {
    get(_target, prop) {
      if (prop === 'then') return (resolve) => resolve(result);
      return () => query;
    },
    apply() {
      return query;
    }
  });

  return {
    from: () => query,
    rpc: () => query,
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      signInWithPassword: async () => ({ data: {}, error: NOT_CONFIGURED }),
      signOut: async () => ({ error: null })
    },
    storage: {
      from: () => ({
        upload: async () => result,
        remove: async () => result,
        getPublicUrl: () => ({ data: { publicUrl: '' } })
      })
    }
  };
}

let client;
if (isConfigured) {
  client = window.supabase.createClient(config.url, config.anonKey);
} else {
  console.warn('Supabase no configurado: copia config.example.js a config.js con tu URL y anon key.');
  client = createOfflineClient();
}

const supabase = client;

// Llama a una Edge Function de Supabase. Devuelve { ok, data }.
export async function invokeFunction(name, body) {
  if (!isConfigured) {
    return { ok: false, data: { error: 'El servicio no está disponible en este momento' } };
  }
  const headers = { 'Content-Type': 'application/json', apikey: config.anonKey };
  // Las claves nuevas (sb_publishable_...) no son JWT: solo van en "apikey".
  // Las claves antiguas (eyJ...) también se envían como Authorization.
  if (!config.anonKey.startsWith('sb_')) headers.Authorization = `Bearer ${config.anonKey}`;

  const response = await fetch(`${config.url}/functions/v1/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({ error: 'Respuesta inválida del servidor' }));
  return { ok: response.ok && !data.error, data };
}

// Utilidades compartidas
export function formatMoney(value) {
  const n = Number(value);
  return (Number.isFinite(n) ? n : 0).toFixed(2);
}

// Convierte un teléfono a formato wa.me (solo dígitos, con código 1 si es local)
export function toWhatsAppNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length === 10 ? `1${digits}` : digits;
}

export default supabase;
