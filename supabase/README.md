# Nube de Gestión Compraventa (Supabase)

Esta carpeta tiene todo lo que necesita la base de datos en la nube:

- `migrations/20261212170000_documentos.sql`: la tabla `documentos` y sus reglas de seguridad
  (cada usuario solo puede leer y cambiar sus propios datos).
- `templates/codigo.html`: el correo en español con el código de 6 cifras para entrar.
- `config.jsonc`: la configuración para probar en local con la herramienta de Supabase.

## Poner en marcha el proyecto real (una sola vez)

1. **Crear el proyecto** en [supabase.com](https://supabase.com) → *New project*.
   - Región: **Central EU (Frankfurt)**, para que los datos se queden en la UE.
   - Guarda la contraseña de la base de datos en un lugar seguro.

2. **Crear la tabla**: *SQL Editor* → *New query* → pega el contenido de
   `migrations/20261212170000_documentos.sql` → *Run*.

3. **Correo con código** (*Authentication* → *Emails* → *Templates*). En **Magic link** y en
   **Confirm signup**:
   - Asunto: `Tu código para entrar en Gestión Compraventa`
   - Cuerpo: el contenido de `templates/codigo.html` (lleva `{{ .Token }}`, que es el código).

4. **Direcciones de la app** (*Authentication* → *URL Configuration*):
   - Site URL: `https://vaydroman-bot.github.io/1/` (o tu dominio cuando lo tengas).

5. **Servidor de correo propio** (*Authentication* → *Emails* → *SMTP Settings*).
   El correo que trae Supabase de serie es solo para pruebas: envía muy pocos correos por hora
   y solo a las direcciones del equipo del proyecto. Para clientes reales hace falta un servicio
   de envío (por ejemplo Brevo o Resend) con un remitente de tu dominio.

6. **Conectar la app**: *Project Settings* → *API Keys*. Copia la **URL del proyecto** y la
   **Publishable key** en `web/config.js`. **Nunca** la *Secret key*.

## Probar en local

Con Docker y la herramienta de Supabase (`npx supabase`):

```
npx supabase start
```

La base de datos se crea con la migración. Los correos con el código se ven en
http://127.0.0.1:54324. Para que la app use la nube local, pon en `web/config.js` la URL
`http://127.0.0.1:54321` y la *Publishable key* que muestra `supabase start`.
