require("dotenv").config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder } = require("discord.js");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const REGION = (process.env.WATCHMODE_REGION || "ES").toUpperCase();

if (!TOKEN || !CLIENT_ID) {
  console.error("Faltan DISCORD_TOKEN o CLIENT_ID en el archivo .env");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder().setName("anime").setDescription("Busca un anime y muestra su información")
    .addStringOption(o => o.setName("nombre").setDescription("Nombre del anime").setRequired(true)),
  new SlashCommandBuilder().setName("recomendar").setDescription("Recibe recomendaciones de anime")
    .addStringOption(o => o.setName("genero").setDescription("Género que te apetece").setRequired(false)
      .addChoices({name:"Acción",value:"Action"},{name:"Aventura",value:"Adventure"},{name:"Comedia",value:"Comedy"},{name:"Romance",value:"Romance"},{name:"Fantasía",value:"Fantasy"},{name:"Terror",value:"Horror"},{name:"Ciencia ficción",value:"Sci-Fi"},{name:"Drama",value:"Drama"})),
  new SlashCommandBuilder().setName("top").setDescription("Muestra animes populares mejor valorados"),
  new SlashCommandBuilder().setName("aleatorio").setDescription("Te descubre un anime al azar"),
  new SlashCommandBuilder().setName("dondever").setDescription("Consulta plataformas para ver un anime")
    .addStringOption(o => o.setName("nombre").setDescription("Nombre del anime").setRequired(true)),
  new SlashCommandBuilder().setName("buscar").setDescription("Busca animes por nombre")
    .addStringOption(o => o.setName("nombre").setDescription("Texto que quieres buscar").setRequired(true))
].map(c => c.toJSON());

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

async function anilist(query, variables = {}) {
  const response = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) throw new Error("AniList no está disponible en este momento.");
  const json = await response.json();
  if (json.errors) throw new Error(json.errors[0]?.message || "Error consultando AniList.");
  return json.data;
}

const MEDIA_FIELDS = `
  id title { romaji english native } description(asHtml:false)
  episodes seasonYear averageScore genres format status
  coverImage { large } siteUrl
`;

function clean(text = "") {
  return text.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

function animeEmbed(anime, heading = null) {
  const title = anime.title?.english || anime.title?.romaji || anime.title?.native || "Anime";
  const embed = new EmbedBuilder()
    .setColor(0xF47AC0)
    .setTitle(heading || title)
    .setURL(anime.siteUrl)
    .setDescription(clean(anime.description || "No hay sinopsis disponible.").slice(0, 900))
    .addFields(
      { name: "Géneros", value: (anime.genres || []).slice(0, 6).join(", ") || "No disponible", inline: true },
      { name: "Episodios", value: String(anime.episodes || "Desconocido"), inline: true },
      { name: "Año", value: String(anime.seasonYear || "Desconocido"), inline: true },
      { name: "Puntuación", value: anime.averageScore ? anime.averageScore + "/100" : "Sin puntuación", inline: true },
      { name: "Formato", value: anime.format || "Desconocido", inline: true },
      { name: "Estado", value: anime.status || "Desconocido", inline: true }
    )
    .setFooter({ text: "Datos de AniList · La disponibilidad puede variar por país" });
  if (anime.coverImage?.large) embed.setThumbnail(anime.coverImage.large);
  return embed;
}

async function searchAnime(name) {
  const data = await anilist(`
    query ($search: String) {
      Media(search: $search, type: ANIME, sort: POPULARITY_DESC) { ${MEDIA_FIELDS} }
    }`, { search: name });
  return data.Media;
}

async function getWatchProviders(name) {
  const key = process.env.WATCHMODE_API_KEY;
  if (!key) return { configured: false };
  const searchUrl = new URL("https://api.watchmode.com/v1/search/");
  searchUrl.searchParams.set("apiKey", key);
  searchUrl.searchParams.set("search_field", "name");
  searchUrl.searchParams.set("search_value", name);
  const searchRes = await fetch(searchUrl);
  if (!searchRes.ok) throw new Error("No se pudo consultar Watchmode.");
  const results = await searchRes.json();
  const match = (results.title_results || []).find(x => /anime|tv|movie/i.test(x.type || "")) || results.title_results?.[0];
  if (!match) return { configured: true, providers: [] };
  const sourceUrl = new URL(`https://api.watchmode.com/v1/title/${match.id}/sources/`);
  sourceUrl.searchParams.set("apiKey", key);
  sourceUrl.searchParams.set("regions", REGION);
  const sourceRes = await fetch(sourceUrl);
  if (!sourceRes.ok) throw new Error("No se pudieron consultar las plataformas.");
  const sources = await sourceRes.json();
  return { configured: true, providers: sources };
}

client.once("ready", () => console.log(`AnimeBot conectado como ${client.user.tag}`));

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  await interaction.deferReply();
  try {
    const command = interaction.commandName;

    if (command === "anime" || command === "buscar") {
      const name = interaction.options.getString("nombre", true);
      const anime = await searchAnime(name);
      if (!anime) return interaction.editReply("No he encontrado ese anime. Prueba con otro nombre.");
      if (command === "anime") return interaction.editReply({ embeds: [animeEmbed(anime)] });
      const data = await anilist(`
        query ($search: String) {
          Page(perPage: 5) { media(search: $search, type: ANIME, sort: POPULARITY_DESC) { ${MEDIA_FIELDS} } }
        }`, { search: name });
      const results = data.Page.media || [];
      return interaction.editReply({ embeds: results.map(a => animeEmbed(a)).slice(0, 5) });
    }

    if (command === "top") {
      const data = await anilist(`
        query { Page(perPage: 5) { media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${MEDIA_FIELDS} } } }
      `);
      return interaction.editReply({ embeds: data.Page.media.map((a, i) => animeEmbed(a, `#${i + 1} · ${a.title.english || a.title.romaji}`)) });
    }

    if (command === "recomendar") {
      const genre = interaction.options.getString("genero");
      const data = await anilist(`
        query ($genre: String) {
          Page(perPage: 5) { media(type: ANIME, genre: $genre, sort: SCORE_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
        }`, { genre });
      const results = data.Page.media || [];
      if (!results.length) return interaction.editReply("No he encontrado recomendaciones para ese género.");
      return interaction.editReply({ content: genre ? `Recomendaciones de **${genre}**:` : "Animes recomendados para ti:", embeds: results.map(a => animeEmbed(a)) });
    }

    if (command === "aleatorio") {
      const page = Math.floor(Math.random() * 20) + 1;
      const data = await anilist(`
        query ($page: Int) { Page(page: $page, perPage: 1) { media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } } }
      `, { page });
      const anime = data.Page.media[0];
      if (!anime) return interaction.editReply("No he podido elegir un anime ahora mismo.");
      return interaction.editReply({ content: "🎲 Tu anime aleatorio:", embeds: [animeEmbed(anime)] });
    }

    if (command === "dondever") {
      const name = interaction.options.getString("nombre", true);
      const result = await getWatchProviders(name);
      if (!result.configured) return interaction.editReply("Para consultar plataformas reales, el administrador debe configurar WATCHMODE_API_KEY en el archivo .env. La búsqueda de anime funciona sin esa clave.");
      if (!result.providers.length) return interaction.editReply(`No aparecen plataformas disponibles para **${name}** en la región ${REGION}. Puede que no esté disponible o que el catálogo no tenga ese título.`);
      const lines = result.providers.slice(0, 15).map(p => {
        const service = p.name || p.source || "Plataforma";
        const type = p.type ? ` · ${p.type}` : "";
        return `• **${service}**${type}${p.web_url ? ` — [Ver] (${p.web_url})` : ""}`;
      });
      return interaction.editReply(`Plataformas encontradas para **${name}** en **${REGION}**:\n${lines.join("\n")}\n\nLa disponibilidad puede cambiar según el país y la fecha.`);
    }
  } catch (error) {
    console.error(error);
    await interaction.editReply("Ha ocurrido un error al consultar los datos. Inténtalo de nuevo más tarde.");
  }
});

async function registerCommands() {
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  const route = GUILD_ID
    ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
    : Routes.applicationCommands(CLIENT_ID);
  await rest.put(route, { body: commands });
  console.log("Comandos de AnimeBot registrados.");
}

registerCommands()
  .then(() => client.login(TOKEN))
  .catch(error => { console.error("No se pudieron registrar los comandos:", error); process.exit(1); });
