# Cordinate documentation

Cordinate is a TypeScript-first framework on top of Discord.js. It discovers command, event, and component modules from your project and routes interactions to their handlers.

## Contents

- [Install and run](#install-and-run)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Commands and deployment](#commands-and-deployment)
- [Prefix commands](#prefix-commands)
- [Events](#events)
- [Components](#components)
- [Middleware and errors](#middleware-and-errors)
- [Context and services](#context-and-services)
- [CLI reference](#cli-reference)
- [Public API](#public-api)

## Install and run

```sh
npm install cordinate discord.js
npx cordinate init
```

Set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID` in the environment. For guild deployment during development, also set `DISCORD_DEV_GUILD_ID`.

The app entry point imports the configuration and connects the Discord client:

```ts
import { createCordinateApp } from "cordinate";
import config from "./app.config.js";

await createCordinateApp(config);
```

`createCordinateApp` returns `{ client, registry }` after login. Make sure the configured intents cover the gateway events your bot needs.

## Configuration

```ts
import { GatewayIntentBits } from "discord.js";
import { defineConfig } from "cordinate";
import path from "node:path";

export default defineConfig({
  token: process.env.DISCORD_TOKEN ?? "",
  clientId: process.env.DISCORD_CLIENT_ID ?? "",
  devGuildId: process.env.DISCORD_DEV_GUILD_ID,
  rootDir: path.resolve("."),
  intents: [GatewayIntentBits.Guilds],
  routing: { namespace: true },
});
```

| Option | Required | Description |
| --- | --- | --- |
| `token` | Yes | Discord bot token used to log in and deploy commands. |
| `clientId` | Yes | Application ID, used by command deployment. |
| `intents` | Yes | Discord.js gateway intents. |
| `rootDir` | Yes | Project root used to resolve discovery directories. |
| `partials` | No | Discord.js partials; defaults to an empty list. |
| `devGuildId` | No | Guild ID required by the development deploy command. |
| `prefix` | No | Enables prefix-command routing for messages beginning with this string. |
| `commandsDir` | No | Commands directory relative to `rootDir`; defaults to `src/commands`. |
| `eventsDir` | No | Events directory relative to `rootDir`; defaults to `src/events`. |
| `componentsDir` | No | Components directory relative to `rootDir`; defaults to `src/components`. |
| `routing.namespace` | No | Group nested command files; defaults to `true`. |
| `mode` | No | `development` or `production`; otherwise inferred from `NODE_ENV`. |
| `logger` | No | Custom logger implementing `info`, `warn`, and `error`. |
| `services` | No | Shared application services exposed to each handler. |
| `middleware` | No | Middleware applied to all command and component handlers. |
| `prefixMiddleware` | No | Middleware applied to prefix commands. |

## Project structure

```text
src/
  app.config.ts
  index.ts
  deploy.ts
  commands/
    ping.ts
    admin/
      ban.ts
  events/
    ready.ts
  components/
    buttons/
    modals/
    select-menus/
```

Each discovered module exports one definition as its default export. Files ending in `.ts` or `.js` are loaded recursively from the configured directories. Directories that do not exist are treated as empty.

## Commands and deployment

Create a command with `defineCommand`. The command's name and description are used when converting it into a slash-command payload; `data` or `buildData` supplies the Discord.js builder.

```ts
import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { defineCommand } from "cordinate";

export default defineCommand({
  name: "ping",
  description: "Check bot latency",
  data: new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check bot latency"),
  async execute({ interaction, replySafe }) {
    await replySafe({
      content: `Pong! ${interaction.client.ws.ping}ms`,
      flags: MessageFlags.Ephemeral,
    });
  },
});
```

Commands in a nested directory are routed as a slash-command group when `routing.namespace` is enabled. For example, `commands/admin/ban.ts` is routed as `admin/ban`. A top-level command is routed by its file name.

### Prefix commands

Prefix commands are opt-in. Set `prefix` and include the Discord.js message intents in the client config:

```ts
intents: [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
],
prefix: "!",
```

The `MessageContent` privileged intent must also be enabled in the Discord Developer Portal. Prefix parsing ignores bot-authored messages, matches the configured prefix at the start of message content, and splits the remaining text on whitespace. The first token is the case-insensitive command name; remaining tokens are `args`. Quotes are not parsed specially.

Create a prefix handler in the commands directory with `definePrefixCommand`. It does not need slash-command `data` or a description:

```ts
import { EmbedBuilder } from "discord.js";
import { definePrefixCommand } from "cordinate";

type BotServices = {
  database: {
    findProfile(userId: string): Promise<{ displayName: string } | null>;
  };
};

export default definePrefixCommand<BotServices>({
  type: "prefix",
  name: "profile",
  aliases: ["me"],
  async execute({ message, args, services, replySafe }) {
    const userId = args[0] ?? message.author.id;
    const profile = await services.database.findProfile(userId);
    const embed = new EmbedBuilder()
      .setTitle(profile?.displayName ?? "Profile not found")
      .setColor(0x5865f2);

    await replySafe({ embeds: [embed] });
  },
});
```

Prefix context provides `message`, `args`, `prefix`, `client`, `config`, `logger`, `services`, and `replySafe`. Prefix command handlers can use aliases and handler-level middleware. Use `prefixMiddleware` for middleware that should run for all prefix commands. Prefix commands are not included in slash-command deployment payloads.

### Database services and embeds

Cordinate does not impose a database engine or ORM. Pass an already configured client or a small adapter through `config.services`, then give the handler's `defineCommand`, `definePrefixCommand`, `defineButton`, `defineModal`, or `defineSelectMenu` an explicit service type parameter. This types `ctx.services` without tying the framework to a database package:

```ts
type BotServices = {
  database: {
    findProfile(userId: string): Promise<{ displayName: string } | null>;
  };
};

// In app config:
services: { database },
```

Use Discord.js's `EmbedBuilder` and pass built embeds through `replySafe({ embeds: [embed] })`. The helper accepts Discord.js reply options; prefix command replies also accept standard message options such as embeds.

Use `buildCommandPayloads(config)` to load command files and return JSON payloads suitable for Discord's application-command REST routes. The scaffold's `src/deploy.ts` demonstrates the supported registration flow:

```sh
npx cordinate deploy --dev
npx cordinate deploy --prod
```

Development deployment requires `devGuildId`; production deployment uses the global application-command route. The deploy command also requires `token` and `clientId`.

## Events

Export event definitions from `src/events`. Event handlers receive the Discord.js event arguments:

```ts
import { defineEvent } from "cordinate";

export default defineEvent({
  name: "clientReady",
  execute(client) {
    console.log(`Ready as ${client.user?.tag ?? "unknown user"}`);
  },
});
```

Multiple event files may listen to the same event name. Each handler is registered with the Discord.js client.

## Components

Component files can define buttons, modals, or select menus. Each kind has a corresponding helper: `defineButton`, `defineModal`, or `defineSelectMenu`. Component IDs must match the IDs used by the Discord.js component builders.

### Buttons

```ts
import { MessageFlags } from "discord.js";
import { defineButton } from "cordinate";

export default defineButton({
  type: "button",
  customId: "confirm",
  async execute({ interaction, replySafe }) {
    await replySafe({
      content: "Confirmed.",
      flags: MessageFlags.Ephemeral,
    });
  },
});
```

### Modals

```ts
import { MessageFlags } from "discord.js";
import { defineModal } from "cordinate";

export default defineModal({
  type: "modal",
  customId: "profile:submit",
  async execute({ interaction, replySafe }) {
    const name = interaction.fields.getTextInputValue("name");
    await replySafe({
      content: `Saved ${name}.`,
      flags: MessageFlags.Ephemeral,
    });
  },
});
```

Use Discord.js's `ModalBuilder` and `TextInputBuilder` in the button handler to display the modal.

### Select menus

`defineSelectMenu` handles all select-menu interactions exposed by Discord.js:

- String select: read the selected option IDs from `interaction.values`.
- User select: use `interaction.users` and, when available, `interaction.members`.
- Role select: use `interaction.roles`.
- Mentionable select: use the resolved users and roles.
- Channel select: use `interaction.channels`.

The interaction type is Discord.js's `AnySelectMenuInteraction`, so it is narrowed with its standard type guards when a handler needs a menu-specific API.

```ts
import { MessageFlags } from "discord.js";
import { defineSelectMenu } from "cordinate";

export default defineSelectMenu({
  type: "select",
  customId: "color",
  async execute({ interaction, replySafe }) {
    const [value] = interaction.values;
    await replySafe({
      content: `Selected: ${value}`,
      flags: MessageFlags.Ephemeral,
    });
  },
});
```

Create the menu with Discord.js builders and send it in a message's `components`. Keep the builder's `customId` identical to the handler's `customId`.

### Wildcard IDs

IDs containing `*` are matched as colon-separated patterns. Each wildcard captures one segment in order:

```ts
export default defineButton({
  type: "button",
  customId: "ticket:close:*",
  async execute({ params }) {
    const [ticketId] = params ?? [];
    // Handle this ticket ID.
  },
});
```

An interaction with ID `ticket:close:abc123` matches this handler with `params` set to `["abc123"]`. The number of ID segments must match the pattern.

## Middleware and errors

Middleware runs in this order:

1. Built-in error boundary.
2. App-level `config.middleware`.
3. Handler-level `middleware`.
4. The handler itself.

Middleware receives the handler context and an async `next` function:

```ts
const logExecution = async (ctx, next) => {
  ctx.logger.info(`Handling ${ctx.interaction.id}`);
  await next();
};
```

App-level middleware uses `Middleware<BaseContext>`; each definition can also supply middleware typed to its command or component context. Call `next()` once to continue. The framework rejects a second call. The default error boundary logs handler exceptions and attempts an ephemeral `Something went wrong.` response using `replySafe`.

## Context and services

Every command and component context includes:

| Property | Description |
| --- | --- |
| `client` | Discord.js client. |
| `interaction` | The command, button, modal, or select-menu interaction. |
| `config` | Runtime application configuration. |
| `logger` | Configured logger. |
| `services` | The shared `config.services` object, or an empty object. |
| `replySafe(options)` | Replies if the interaction is new; follows up if it was already replied to or deferred. |
| `deferSafe(options?)` | Defers only if the interaction has not already been acknowledged. |
| `params` | Captured wildcard ID segments on component contexts. |

Command contexts additionally expose a `ChatInputCommandInteraction`; component contexts narrow `interaction` to the corresponding Discord.js interaction type.

## CLI reference

| Command | Description |
| --- | --- |
| `cordinate init` | Scaffold an application in the current directory. |
| `cordinate dev` | Run the app entry point with `tsx`. |
| `cordinate start` | Run the built `dist/index.js`. |
| `cordinate build` | Build the app with `tsup`. |
| `cordinate deploy --dev` | Register commands to `devGuildId`. |
| `cordinate deploy --prod` | Register global application commands. |

## Public API

- App: `createCordinateApp`, `defineConfig`
- Definitions: `defineCommand`, `defineEvent`, `defineButton`, `defineModal`, `defineSelectMenu`
- Deployment and loading: `buildCommandPayloads`, `loadRegistry`
- Middleware and logging: `composeMiddleware`, `errorBoundary`, `createLogger`
- Types: `AppConfig`, `BaseContext`, command, event, button, modal, select-menu, and middleware definitions/contexts
