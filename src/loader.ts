import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs/promises";
import { Registry } from "./registry.js";
import type {
  AppConfig,
  ButtonDef,
  CommandDef,
  CommandRoute,
  EventDef,
  LoggerLike,
  ModalDef,
  PrefixCommandDef,
  SelectMenuDef,
} from "./types.js";
import { createLogger } from "./logger.js";

type LoadSummary = {
  commands: number;
  events: number;
  components: number;
};

async function walkFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath)));
      continue;
    }
    if (entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".js"))) {
      files.push(fullPath);
    }
  }
  return files;
}

function getCommandsDir(config: AppConfig) {
  return path.resolve(config.rootDir, config.commandsDir ?? "src/commands");
}

function getEventsDir(config: AppConfig) {
  return path.resolve(config.rootDir, config.eventsDir ?? "src/events");
}

function getComponentsDir(config: AppConfig) {
  return path.resolve(config.rootDir, config.componentsDir ?? "src/components");
}

function buildRoute(
  filePath: string,
  baseDir: string,
  namespace: boolean,
): CommandRoute {
  const rel = path.relative(baseDir, filePath).replace(/\\/g, "/");
  const noExt = rel.replace(/\.[^.]+$/, "");
  const segments = noExt.split("/").filter(Boolean);
  const name = segments[segments.length - 1];
  const group = namespace && segments.length > 1 ? segments[0] : undefined;
  const key = group ? `${group}/${name}` : name;
  return { key, name, group, filePath };
}

function validateCommand(def: CommandDef, filePath: string, logger: LoggerLike) {
  const missing: string[] = [];
  if (!def.name) missing.push("name");
  if (!def.description) missing.push("description");
  if (!def.execute) missing.push("execute");
  if (!def.data && !def.buildData) missing.push("data or buildData");

  if (missing.length > 0) {
    logger.error(
      `Command load failed: ${filePath} missing ${missing.join(", ")}`,
    );
    return false;
  }
  return true;
}

function validatePrefixCommand(
  def: PrefixCommandDef,
  filePath: string,
  logger: LoggerLike,
) {
  const missing: string[] = [];
  if (!def.name) missing.push("name");
  if (!def.execute) missing.push("execute");
  if (def.aliases?.some((alias) => !alias.trim())) {
    logger.error(`Prefix command load failed: ${filePath} contains an empty alias`);
    return false;
  }
  if (missing.length > 0) {
    logger.error(
      `Prefix command load failed: ${filePath} missing ${missing.join(", ")}`,
    );
    return false;
  }
  return true;
}

function validateEvent(def: EventDef, filePath: string, logger: LoggerLike) {
  if (!def.name || !def.execute) {
    logger.error(
      `Event load failed: ${filePath} missing name or execute`,
    );
    return false;
  }
  return true;
}

function validateButton(def: ButtonDef, filePath: string, logger: LoggerLike) {
  if (!def.customId || !def.execute) {
    logger.error(
      `Button load failed: ${filePath} missing customId or execute`,
    );
    return false;
  }
  return true;
}

function validateModal(def: ModalDef, filePath: string, logger: LoggerLike) {
  if (!def.customId || !def.execute) {
    logger.error(
      `Modal load failed: ${filePath} missing customId or execute`,
    );
    return false;
  }
  return true;
}

function validateSelectMenu(
  def: SelectMenuDef,
  filePath: string,
  logger: LoggerLike,
) {
  if (!def.customId || !def.execute) {
    logger.error(
      `Select menu load failed: ${filePath} missing customId or execute`,
    );
    return false;
  }
  return true;
}

export async function loadRegistry(config: AppConfig) {
  const mode =
    config.mode ?? (process.env.NODE_ENV === "production" ? "production" : "development");
  const logger = config.logger ?? createLogger(mode);
  const registry = new Registry();
  const namespace = config.routing?.namespace ?? true;

  const commandsDir = getCommandsDir(config);
  const eventsDir = getEventsDir(config);
  const componentsDir = getComponentsDir(config);

  const commandFiles = await walkFiles(commandsDir).catch(() => []);
  const eventFiles = await walkFiles(eventsDir).catch(() => []);
  const componentFiles = await walkFiles(componentsDir).catch(() => []);

  for (const filePath of commandFiles) {
    const mod = await import(pathToFileURL(filePath).href);
    const def = mod.default as CommandDef | PrefixCommandDef | undefined;
    if (!def) continue;
    if (def.type === "prefix") {
      if (!validatePrefixCommand(def, filePath, logger)) continue;
      registry.registerPrefixCommand(def);
      continue;
    }
    if (!validateCommand(def, filePath, logger)) continue;
    const route = buildRoute(filePath, commandsDir, namespace);
    registry.registerCommand({ def, route });
  }

  for (const filePath of eventFiles) {
    const mod = await import(pathToFileURL(filePath).href);
    const def = mod.default as EventDef | undefined;
    if (!def || !validateEvent(def, filePath, logger)) continue;
    registry.registerEvent(def);
  }

  for (const filePath of componentFiles) {
    const mod = await import(pathToFileURL(filePath).href);
    const def = mod.default as ButtonDef | ModalDef | SelectMenuDef | undefined;
    if (!def) continue;
    if (def.type === "button") {
      if (!validateButton(def, filePath, logger)) continue;
      registry.registerButton(def);
      continue;
    }
    if (def.type === "modal") {
      if (!validateModal(def, filePath, logger)) continue;
      registry.registerModal(def);
      continue;
    }
    if (def.type === "select") {
      if (!validateSelectMenu(def, filePath, logger)) continue;
      registry.registerSelectMenu(def);
      continue;
    }
    logger.error(
      `Component load failed: ${filePath} missing type`,
    );
  }

  const summary: LoadSummary = {
    commands:
      registry.commands.size +
      new Set(registry.prefixCommands.values()).size,
    events: Array.from(registry.events.values()).reduce(
      (sum, list) => sum + list.length,
      0,
    ),
    components:
      registry.buttons.size +
      registry.modals.size +
      registry.buttonPatterns.length +
      registry.modalPatterns.length +
      registry.selectMenus.size +
      registry.selectMenuPatterns.length,
  };

  return { registry, summary };
}
