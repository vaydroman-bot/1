/*
 * Configuración de la nube (Supabase).
 *
 * Pon aquí la URL del proyecto y la clave pública ("Publishable key" o "anon key")
 * que aparecen en Supabase → Project Settings → API Keys.
 * Esa clave está hecha para ir en la app: los datos están protegidos por las reglas
 * de seguridad de la base de datos (cada usuario solo ve lo suyo).
 * NUNCA pongas aquí la clave secreta ("Secret key" o "service_role").
 *
 * Si se dejan vacías, la app funciona solo en el dispositivo, sin cuentas.
 */
window.GC_CONFIG = {
  supabaseUrl: '',
  supabaseKey: '',
};
