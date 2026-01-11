import type {
  ChatInputCommandInteraction,
  ButtonInteraction,
  Client,
  Interaction,
  ModalSubmitInteraction,
} from "discord.js";
import type {
  AppConfig,
  BaseContext,
  ButtonContext,
  CommandContext,
  LoggerLike,
  ModalContext,
} from "./types.js";
import type { Registry } from "./registry.js";
import { composeMiddleware, errorBoundary } from "./middleware.js";
import { createLogger } from "./logger.js";

function resolveCommandKey(interaction: ChatInputCommandInteraction) {
  const group = interaction.options.getSubcommandGroup(false);
  const sub = interaction.options.getSubcommand(false);

  if (group && sub) {
    return `${group}/${sub}`;
  }
  if (!group && sub) {
    return `${interaction.commandName}/${sub}`;
  }
  return interaction.commandName;
}

async function replySafe(
  interaction: ChatInputCommandInteraction | ButtonInteraction | ModalSubmitInteraction,
  options: Parameters<ChatInputCommandInteraction["reply"]>[0],
) {
  if (interaction.replied || interaction.deferred) {
    await interaction.followUp(options);
    return;
  }
  await interaction.reply(options);
}

async function deferSafe(
  interaction: ChatInputCommandInteraction | ButtonInteraction | ModalSubmitInteraction,
  options?: Parameters<ChatInputCommandInteraction["deferReply"]>[0],
) {
  if (interaction.replied || interaction.deferred) return;
  await interaction.deferReply(options);
}

function matchPattern(pattern: string, customId: string) {
  if (!pattern.includes("*")) {
    return pattern === customId ? [] : null;
  }
  const patternParts = pattern.split(":");
  const idParts = customId.split(":");
  if (patternParts.length !== idParts.length) return null;
  const params: string[] = [];
  for (let i = 0; i < patternParts.length; i += 1) {
    const part = patternParts[i];
    const id = idParts[i];
    if (part === "*") {
      params.push(id);
      continue;
    }
    if (part !== id) return null;
  }
  return params;
}

function matchComponent(
  customId: string,
  exact: Map<string, { customId: string }>,
  patterns: { pattern: string; def: { customId: string } }[],
) {
  const direct = exact.get(customId);
  if (direct) {
    return { def: direct, params: [] as string[] };
  }
  for (const entry of patterns) {
    const params = matchPattern(entry.pattern, customId);
    if (params) {
      return { def: entry.def, params };
    }
  }
  return null;
}

function buildBaseContext(
  client: Client,
  interaction: ChatInputCommandInteraction | ButtonInteraction | ModalSubmitInteraction,
  config: AppConfig,
  logger: LoggerLike,
): BaseContext {
  return {
    client,
    interaction,
    config,
    logger,
    services: config.services ?? {},
    replySafe: (options: Parameters<ChatInputCommandInteraction["reply"]>[0]) =>
      replySafe(interaction, options),
    deferSafe: (options?: Parameters<ChatInputCommandInteraction["deferReply"]>[0]) =>
      deferSafe(interaction, options),
  };
}

export function createRouter(client: Client, registry: Registry, config: AppConfig) {
  const mode =
    config.mode ?? (process.env.NODE_ENV === "production" ? "production" : "development");
  const logger = config.logger ?? createLogger(mode);

  return async (interaction: Interaction) => {
    if (interaction.isChatInputCommand()) {
      const key = resolveCommandKey(interaction);
      const entry = registry.commands.get(key);
      if (!entry) {
        logger.warn(`No command found for ${key}`);
        return;
      }

      logger.info(`Command invoked: ${key}`);
      const ctx: CommandContext = {
        ...buildBaseContext(client, interaction, config, logger),
        interaction,
      };
      const middleware = [
        errorBoundary(logger),
        ...(config.middleware ?? []),
        ...(entry.def.middleware ?? []),
      ];
      const run = composeMiddleware(middleware, entry.def.execute);
      await run(ctx);
      return;
    }

    if (interaction.isButton()) {
      const match = matchComponent(
        interaction.customId,
        registry.buttons,
        registry.buttonPatterns,
      );
      if (!match) return;
      logger.info(`Button invoked: ${interaction.customId}`);
      const ctx: ButtonContext = {
        ...buildBaseContext(client, interaction, config, logger),
        interaction,
        params: match.params,
      };
      const def = match.def;
      const middleware = [
        errorBoundary(logger),
        ...(config.middleware ?? []),
        ...(def.middleware ?? []),
      ];
      const run = composeMiddleware(middleware, def.execute);
      await run(ctx);
      return;
    }

    if (interaction.isModalSubmit()) {
      const match = matchComponent(
        interaction.customId,
        registry.modals,
        registry.modalPatterns,
      );
      if (!match) return;
      logger.info(`Modal invoked: ${interaction.customId}`);
      const ctx: ModalContext = {
        ...buildBaseContext(client, interaction, config, logger),
        interaction,
        params: match.params,
      };
      const def = match.def;
      const middleware = [
        errorBoundary(logger),
        ...(config.middleware ?? []),
        ...(def.middleware ?? []),
      ];
      const run = composeMiddleware(middleware, def.execute);
      await run(ctx);
    }
  };
}
