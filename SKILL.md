---
name: cordinate-bot-development
description: Build, extend, and troubleshoot Discord bots using Cordinate's file-based commands, events, components, middleware, and CLI.
---

# Cordinate bot development

Use this skill when creating or changing an application built with Cordinate. Read [DOCS.md](DOCS.md) for user-facing details and [README.md](README.md) for the quick start.

## Agent workflow

1. Inspect the target app's `package.json`, Cordinate/Discord.js versions, config, and source layout. Preserve existing project conventions and avoid overwriting user files.
2. Confirm the requested behavior is supported by the installed version. Use Discord.js builders and types; do not invent Cordinate APIs.
3. Implement the smallest complete change in the relevant command, event, component, config, or middleware file. Keep each discovered definition as a module's default export.
4. Check command names, builder data, component `customId`s, intents, and deployment target for consistency.
5. Run the app's existing checks. For changes to this framework, run `npm run build`, `npx tsc --noEmit`, and `git diff --check`. There is no configured test or lint script.
6. Report files changed, checks run, required environment/configuration, and any command-registration step. Never claim a live Discord test or deployment unless it actually occurred.

## Supported feature surface

| Area | Cordinate support |
| --- | --- |
| Commands | Chat-input slash commands and opt-in prefix commands with aliases and whitespace-split args; nested file namespaces can generate slash-command groups. |
| Events | Discord.js client events, including multiple handlers for one event name. |
| Components | Buttons, modal submissions, and string, user, role, mentionable, and channel select-menu interactions. |
| Routing | Exact component IDs and colon-separated wildcard IDs. |
| Shared behavior | App and handler middleware, error boundary, logger, shared services, safe reply/defer helpers. |
| Deployment | Build slash-command payloads and scaffold guild/global registration scripts. |

Use Discord.js directly for builders and APIs. Cordinate does not currently route autocomplete, user/message context-menu commands, or generic component interactions beyond buttons, modal submits, and select menus. `CommandDef.cooldown` is present in the type but is not enforced by the router; do not promise cooldown behavior unless implementing it.

Embeds and other message components are built with Discord.js and passed through normal reply options. Database/ORM integration is vendor-neutral: inject a configured client or adapter through `config.services`, then use a service type parameter such as `definePrefixCommand<BotServices>(...)`. Cordinate does not create database connections, manage migrations, or provide a built-in ORM.

## Project layout and discovery

Default discovery paths are relative to `rootDir`:

```text
src/commands/       # command definitions
src/events/         # gateway event definitions
src/components/     # button, modal, and select-menu definitions
```

Set `commandsDir`, `eventsDir`, or `componentsDir` to customize them. The loader recursively discovers `.ts` and `.js` files and reads the default export. Missing default directories load as empty. Keep one definition per file and name files/folders to produce the intended route.

Keep local ESM imports consistent with the app's setup (typically `.js` suffixes in TypeScript source). Do not put generated build output, credentials, or deployment artifacts in source modules.

## Configuration and lifecycle

Use `defineConfig` and pass the config to `createCordinateApp` or `buildCommandPayloads`:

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

Config options: required `token`, `clientId`, `intents`, and `rootDir`; optional `partials`, `devGuildId`, `prefix`, the three discovery directories, `routing.namespace`, `mode`, `logger`, `services`, app-wide `middleware`, and `prefixMiddleware`. Mode defaults from `NODE_ENV`. Keep intents minimal and enable any required privileged intents in the Discord Developer Portal too.

Prefix commands are enabled only when `prefix` is set. Add `GatewayIntentBits.GuildMessages` and `GatewayIntentBits.MessageContent` to receive message content, and enable the privileged Message Content intent in the Developer Portal. `prefixMiddleware` applies only to prefix commands; regular `middleware` applies to slash commands and interaction components.

`createCordinateApp(config)` loads definitions, registers client events and interaction routing, logs in, and resolves to `{ client, registry }`. `buildCommandPayloads(config)` loads commands and returns JSON command payloads; it does not deploy them.

## Commands

Use `defineCommand` with `name`, `description`, `data` or `buildData`, and an async `execute`:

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

Keep `data`'s name aligned with the file route and definition. A top-level `commands/ping.ts` routes as `ping`. With the default `routing.namespace: true`, `commands/admin/ban.ts` routes as `admin/ban` and is published as a command group.

For grouped commands, use `buildData` to return a `SlashCommandSubcommandBuilder` with the intended subcommand name, description, and options. A root `SlashCommandBuilder` is converted to a subcommand using only the route name and definition description; its options are not copied.

### Prefix commands

Use `definePrefixCommand` with `type: "prefix"`, a command `name`, optional aliases, and an async `execute`. Place prefix definitions in the discovered commands directory:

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
    const profile = await services.database.findProfile(
      args[0] ?? message.author.id,
    );
    const embed = new EmbedBuilder()
      .setTitle(profile?.displayName ?? "Profile not found")
      .setColor(0x5865f2);
    await replySafe({ embeds: [embed] });
  },
});
```

With `prefix: "!"`, `!profile 123` calls the handler with `args: ["123"]`; aliases are case-insensitive. Parsing splits on whitespace and does not implement quoted arguments. Bot-authored messages are ignored. Prefix handlers use Discord.js message replies and are excluded from slash-command payload generation.

## Events

Use `defineEvent` with the exact Discord.js event name. The handler receives event arguments and may return `void` or a promise:

```ts
import { defineEvent } from "cordinate";

export default defineEvent({
  name: "clientReady",
  execute(client) {
    console.log(`Ready as ${client.user?.tag ?? "unknown user"}`);
  },
});
```

Multiple event files may subscribe to one event. Use events for gateway events or custom interaction handling not covered by the built-in router; follow Discord.js's event types and acknowledge interactions correctly.

## Components

All components are Discord.js-built; Cordinate registers handlers from files under `src/components`. Set the definition's `customId` to exactly match the ID in the message/modal builder.

| Component | Helper and discriminator | Interaction context |
| --- | --- | --- |
| Button | `defineButton({ type: "button", ... })` | `ButtonInteraction` |
| Modal submit | `defineModal({ type: "modal", ... })` | `ModalSubmitInteraction` |
| Any select menu | `defineSelectMenu({ type: "select", ... })` | `AnySelectMenuInteraction` |

Select types supported through Discord.js: string, user, role, mentionable, and channel. String selects expose `interaction.values`. For entity selects, use the resolved `users`, `members`, `roles`, or `channels` where applicable, and narrow with Discord.js type guards before relying on type-specific properties.

Use `interaction.showModal(modal)` in a button handler to present a modal. Modal submit handlers can read text fields with `interaction.fields.getTextInputValue(customId)`. Build buttons, modal forms, and selects with Discord.js builders and include them in message components as required by Discord.

### Wildcard custom IDs

An ID containing `*` is matched as colon-delimited segments. Every wildcard captures exactly one segment into `ctx.params`:

```ts
export default defineButton({
  type: "button",
  customId: "ticket:close:*",
  async execute({ params }) {
    const [ticketId] = params ?? [];
    // Load and authorize this ticket before closing it.
  },
});
```

`ticket:close:abc123` matches with `params: ["abc123"]`; a different number of segments does not match. Exact IDs are checked before patterns. A match only selects a handler—it never grants authorization.

## Interaction acknowledgement and context

Command and component handlers receive:

- `client`, `interaction`, `config`, `logger`, and `services`.
- `replySafe(options)`: calls `reply` if new, otherwise `followUp` after reply/defer.
- `deferSafe(options?)`: calls `deferReply` only if not already acknowledged.
- `params` on components when wildcard segments were captured.

These helpers prevent duplicate acknowledgement; they do not choose public versus ephemeral visibility or guarantee the interaction token remains valid. Set `MessageFlags.Ephemeral` explicitly where appropriate. Acknowledge promptly and defer before slow work.

The base context's `services` is `config.services` or an empty object. Define app services in the consuming app and use them through `ctx.services`; do not add global mutable state to command/component modules.

Prefix contexts instead expose `message`, whitespace-split `args`, configured `prefix`, and `replySafe` backed by `message.reply`. Explicit service type parameters on handler definition helpers make `ctx.services` type-safe. Inject configured DB clients/adapters through `config.services`; the framework intentionally does not choose an ORM, open connections, or run migrations.

## Middleware, logging, and failures

Execution order is: built-in error boundary, app-level middleware, handler-level middleware, then the handler. Middleware receives `(ctx, next)` and must `await next()` to continue. `next()` must not be called more than once.

App-level middleware uses `Middleware<BaseContext>`; per-handler middleware uses the corresponding command or component context. The default boundary logs thrown handler errors and attempts an ephemeral error response. Do not silently swallow exceptions in custom middleware; use the configured `ctx.logger` for actionable operational errors.

The logger interface is `info(message)`, `warn(message)`, and `error(message)`. Never log bot tokens or other secrets, and avoid logging sensitive user interaction content.

## CLI and command registration

`cordinate init` scaffolds an app with config, command/event examples, optional button/modal/select examples, and deploy scripts. The generated app scripts include `dev`, `build`, `start`, `deploy:dev`, and `deploy:prod`.

CLI commands:

```sh
npx cordinate init
npx cordinate dev
npx cordinate build
npx cordinate start
npx cordinate deploy --dev
npx cordinate deploy --prod
```

Guild deployment requires `devGuildId`; both deploy modes require `token` and `clientId`. `buildCommandPayloads` only creates payloads; the scaffold's `src/deploy.ts` uses Discord.js REST to register them. Never deploy globally or modify production commands unless the user explicitly asks. Prefer guild deploy for development.

## Security and reliability

- Treat option values, custom ID parameters, message content, and resolved entities as untrusted input.
- Validate identifiers, permissions, ownership, and authorization in handlers; IDs and Discord component visibility are not access control.
- Keep secrets in environment variables or the app's secret manager, never in committed config or examples.
- Use only the intents and permissions needed for the requested feature.
- Preserve the user's existing dependencies, data, and project structure. Do not add a package or persistence layer unless required.

## Validation and handoff

For this framework repository:

```sh
npm run build
npx tsc --noEmit
git diff --check
```

For consuming apps, inspect `package.json` and run available validation scripts; do not assume there is a test or lint command. Validate the specific changed behavior where practical. In the handoff, mention any required environment variables, intents/permissions, command registration, and what was not live-tested.
