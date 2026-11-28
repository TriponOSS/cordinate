import type {
  ChatInputCommandInteraction,
  Client,
  ButtonInteraction,
  AnySelectMenuInteraction,
  Message,
  MessageReplyOptions,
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

type ContextWithServices<
  TContext,
  TServices extends Record<string, unknown>,
> = Omit<TContext, "services"> & { services: TServices };

export type CommandDataBuilder =
  | SlashCommandBuilder
  | SlashCommandSubcommandBuilder;

export type CommandRoute = {
  key: string;
  name: string;
  group?: string;
  filePath: string;
};

export type CommandDef<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> = {
  type?: "slash";
  name: string;
  description: string;
  data?: SlashCommandBuilder;
  buildData?: () => CommandDataBuilder;
  execute: (ctx: ContextWithServices<CommandContext, TServices>) => Promise<void>;
  cooldown?: number;
  middleware?: Middleware<ContextWithServices<CommandContext, TServices>>[];
};

export type PrefixCommandContext = {
  client: Client;
  message: Message;
  args: string[];
  prefix: string;
  config: AppConfig;
  logger: LoggerLike;
  services: Record<string, unknown>;
  replySafe: (options: MessageReplyOptions) => Promise<Message>;
};

export type PrefixCommandDef<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> = {
  type: "prefix";
  name: string;
  description?: string;
  aliases?: string[];
  execute: (
    ctx: ContextWithServices<PrefixCommandContext, TServices>,
  ) => Promise<void>;
  middleware?: Middleware<
    ContextWithServices<PrefixCommandContext, TServices>
  >[];
};

export type EventDef = {
  name: string;
  execute: (...args: unknown[]) => Promise<void> | void;
};

export type ButtonDef<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> = {
  type: "button";
  customId: string;
  execute: (ctx: ContextWithServices<ButtonContext, TServices>) => Promise<void>;
  middleware?: Middleware<ContextWithServices<ButtonContext, TServices>>[];
};

export type ModalDef<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> = {
  type: "modal";
  customId: string;
  execute: (ctx: ContextWithServices<ModalContext, TServices>) => Promise<void>;
  middleware?: Middleware<ContextWithServices<ModalContext, TServices>>[];
};

export type SelectMenuDef<
  TServices extends Record<string, unknown> = Record<string, unknown>,
> = {
  type: "select";
  customId: string;
  execute: (
    ctx: ContextWithServices<SelectMenuContext, TServices>,
  ) => Promise<void>;
  middleware?: Middleware<ContextWithServices<SelectMenuContext, TServices>>[];
};

export type AppConfig = {
  token: string;
  clientId: string;
  intents: number[];
  partials?: number[];
  devGuildId?: string;
  prefix?: string;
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
  prefixMiddleware?: Middleware<PrefixCommandContext>[];
};

export type BaseContext = {
  client: Client;
  interaction:
    | ChatInputCommandInteraction
    | ButtonInteraction
    | AnySelectMenuInteraction
    | ModalSubmitInteraction;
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

export type SelectMenuContext = BaseContext & {
  interaction: AnySelectMenuInteraction;
  params?: string[];
};
