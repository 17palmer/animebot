# AnimeBot 🎌

Bot de Discord en español para descubrir anime, consultar información y buscar plataformas de streaming.

## Comandos

- `/anime nombre` — sinopsis, portada, géneros, episodios, año y puntuación.
- `/buscar nombre` — muestra hasta cinco resultados.
- `/recomendar genero` — recomendaciones por género (opcional).
- `/top` — animes mejor puntuados.
- `/aleatorio` — descubre un anime al azar.
- `/dondever nombre` — consulta plataformas disponibles en el país configurado.

## Instalación

Necesitas Node.js 18 o superior y una aplicación/bot creado en el [Discord Developer Portal](https://discord.com/developers/applications).

1. Clona el repositorio y entra en la carpeta.
2. Instala dependencias con `npm install`.
3. Copia `.env.example` a un archivo llamado `.env`.
4. Rellena `DISCORD_TOKEN` y `CLIENT_ID`.
5. Invita el bot al servidor con los permisos **bot** y **applications.commands**.
6. Ejecuta `npm start`.

Para registrar los comandos instantáneamente en un servidor de pruebas, rellena también `GUILD_ID`. Si lo dejas vacío, se registran globalmente y Discord puede tardar un poco en propagarlos.

## Plataformas de streaming

La información de anime se obtiene de AniList y funciona sin API key. Para consultar proveedores de streaming se necesita una clave de Watchmode: configura `WATCHMODE_API_KEY` y, si quieres, `WATCHMODE_REGION=ES`. Sin esa clave, `/dondever` explica cómo activarlo en lugar de inventar plataformas.

## Seguridad

No compartas tu token de Discord ni subas el archivo `.env` a GitHub. Si el token se filtra, regénéralo desde el Developer Portal.
