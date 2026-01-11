import type {
  ChatInputCommandInteraction,
  Client,
  ButtonInteraction,
  ModalSubmitInteraction,
  SlashCommandBuilder,
  SlashCommandSubcommandBuilder,
} from "discord.js";

export type LoggerLike = {
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
};

export type Middleware<TContext> = (
  ctx: TContext,
  next: () => Promise<void>,
) => Promise<void>;

export type CommandDataBuilder =
  | SlashCommandBuilder
  | SlashCommandSubcommandBuilder;

export type CommandRoute = {
  key: string;
  name: string;
  group?: string;
  filePath: string;
};

export type CommandDef = {
  name: string;
  description: string;
  data?: SlashCommandBuilder;
  buildData?: () => CommandDataBuilder;
  execute: (ctx: CommandContext) => Promise<void>;
  cooldown?: number;
  middleware?: Middleware<CommandContext>[];
};

export type EventDef = {
  name: string;
  execute: (...args: unknown[]) => Promise<void> | void;
};

export type ButtonDef = {
  type: "button";
  customId: string;
  execute: (ctx: ButtonContext) => Promise<void>;
  middleware?: Middleware<ButtonContext>[];
};

export type ModalDef = {
  type: "modal";
  customId: string;
  execute: (ctx: ModalContext) => Promise<void>;
  middleware?: Middleware<ModalContext>[];
};

export type AppConfig = {
  token: string;
  clientId: string;
  intents: number[];
  partials?: number[];
  devGuildId?: string;
  rootDir: string;
  commandsDir?: string;
  eventsDir?: string;
  componentsDir?: string;
  routing?: {
    namespace?: boolean;
  };
  mode?: "development" | "production";
  logger?: LoggerLike;
  services?: Record<string, unknown>;
  middleware?: Middleware<BaseContext>[];
};

export type BaseContext = {
  client: Client;
  interaction: ChatInputCommandInteraction | ButtonInteraction | ModalSubmitInteraction;
  config: AppConfig;
  logger: LoggerLike;
  services: Record<string, unknown>;
  replySafe: (options: Parameters<ChatInputCommandInteraction["reply"]>[0]) => Promise<void>;
  deferSafe: (options?: Parameters<ChatInputCommandInteraction["deferReply"]>[0]) => Promise<void>;
};

export type CommandContext = BaseContext & {
  interaction: ChatInputCommandInteraction;
};

export type ButtonContext = BaseContext & {
  interaction: ButtonInteraction;
  params?: string[];
};

export type ModalContext = BaseContext & {
  interaction: ModalSubmitInteraction;
  params?: string[];
};
