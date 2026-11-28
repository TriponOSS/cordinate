import { Client, SlashCommandBuilder } from "discord.js";
import { loadRegistry } from "./loader.js";
import { createPrefixRouter, createRouter } from "./router.js";
import { buildCommandData, coerceSubcommand, makeGroupDescription } from "./utils.js";
import type {
  AppConfig,
  ButtonDef,
  CommandDef,
  EventDef,
  ModalDef,
  PrefixCommandDef,
  SelectMenuDef,
} from "./types.js";
import { createLogger, logStartup } from "./logger.js";

export function defineCommand<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(def: CommandDef<TServices>) {
  return def;
}

export function definePrefixCommand<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(def: PrefixCommandDef<TServices>) {
  return def;
}

export function defineEvent(def: EventDef) {
  return def;
}

export function defineButton<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(def: ButtonDef<TServices>) {
  return def;
}

export function defineModal<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(def: ModalDef<TServices>) {
  return def;
}

export function defineSelectMenu<
  TServices extends Record<string, unknown> = Record<string, unknown>,
>(def: SelectMenuDef<TServices>) {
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
  if (runtimeConfig.prefix) {
    client.on("messageCreate", createPrefixRouter(client, registry, runtimeConfig));
  }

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
export type {
  AppConfig,
  BaseContext,
  ButtonContext,
  ButtonDef,
  CommandContext,
  CommandDef,
  EventDef,
  LoggerLike,
  Middleware,
  ModalContext,
  ModalDef,
  PrefixCommandContext,
  PrefixCommandDef,
  SelectMenuContext,
  SelectMenuDef,
} from "./types.js";
