import { Client, SlashCommandBuilder } from "discord.js";
import { loadRegistry } from "./loader.js";
import { createRouter } from "./router.js";
import { buildCommandData, coerceSubcommand, makeGroupDescription } from "./utils.js";
import type { AppConfig, ButtonDef, CommandDef, EventDef, ModalDef } from "./types.js";
import { createLogger, logStartup } from "./logger.js";

export function defineCommand(def: CommandDef) {
  return def;
}

export function defineEvent(def: EventDef) {
  return def;
}

export function defineButton(def: ButtonDef) {
  return def;
}

export function defineModal(def: ModalDef) {
  return def;
}

export function defineConfig(config: AppConfig) {
  return config;
}

export async function createCordinateApp(config: AppConfig) {
  const mode =
    config.mode ?? (process.env.NODE_ENV === "production" ? "production" : "development");
  const logger = config.logger ?? createLogger(mode);
  const runtimeConfig = { ...config, logger, mode };

  logStartup(logger);
  const client = new Client({
    intents: runtimeConfig.intents,
    partials: runtimeConfig.partials ?? [],
  });

  const { registry, summary } = await loadRegistry(runtimeConfig);

  for (const [eventName, handlers] of registry.events.entries()) {
    for (const handler of handlers) {
      client.on(eventName, (...args) => handler.execute(...args));
    }
  }

  client.on("interactionCreate", createRouter(client, registry, runtimeConfig));

  logger.info(
    `Loaded ${summary.commands} commands, ${summary.events} events, ${summary.components} components.`,
  );

  await client.login(runtimeConfig.token);

  return { client, registry };
}

export async function buildCommandPayloads(config: AppConfig) {
  const mode =
    config.mode ?? (process.env.NODE_ENV === "production" ? "production" : "development");
  const logger = config.logger ?? createLogger(mode);
  const { registry } = await loadRegistry({ ...config, logger, mode });
  const grouped: Record<string, { def: CommandDef; routeKey: string }[]> = {};
  const payloads = [];

  for (const entry of registry.commands.values()) {
    const { def, route } = entry;
    if (route.group) {
      grouped[route.group] ??= [];
      grouped[route.group].push({ def, routeKey: route.key });
      continue;
    }
    const data = buildCommandData(def);
    payloads.push(data.toJSON());
  }

  for (const [group, items] of Object.entries(grouped)) {
    const builder = new SlashCommandBuilder()
      .setName(group)
      .setDescription(makeGroupDescription(group));
    for (const item of items) {
      const entry = registry.commands.get(item.routeKey);
      if (!entry) continue;
      builder.addSubcommand(coerceSubcommand(entry.def, entry.route));
    }
    payloads.push(builder.toJSON());
  }

  return payloads;
}

export { loadRegistry };
export { composeMiddleware, errorBoundary } from "./middleware.js";
export { createLogger } from "./logger.js";
