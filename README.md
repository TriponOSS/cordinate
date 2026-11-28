<div align="center">

# Cordinate

### A clean, file-based framework for Discord.js bots.

Prefix and slash commands, events, buttons, modals, and every Discord select menu—organized into a small TypeScript-first runtime.

[Getting started](#quick-start) · [Component guide](#components) · [Full documentation](DOCS.md)

</div>

---

## What you get

- **File-based discovery** for slash commands, gateway events, and interactive components.
- **Prefix commands** with aliases, parsed arguments, and their own middleware.
- **Namespaced slash commands** from nested command folders.
- **Reusable middleware** at app and handler level, with a built-in error boundary.
- **Component routing** for buttons, modals, and string, user, role, mentionable, and channel selects.
- **Wildcard custom IDs** with captured parameters, such as `ticket:close:*`.
- **CLI scaffolding and deployment helpers** to get from project to running bot quickly.

## Quick start

```sh
npm install cordinate discord.js
npx cordinate init
```

The scaffold creates an app config, starter command and event, and optional button, modal, and select-menu examples. Set `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, and (for development deployment) `DISCORD_DEV_GUILD_ID`, then run:

```sh
npm run deploy:dev
npm run dev
```

Minimal app config:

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
});
```

Run the app from `src/index.ts`:

```ts
import { createCordinateApp } from "cordinate";
import config from "./app.config.js";

await createCordinateApp(config);
```

## Components

Build messages with Discord.js builders as usual; Cordinate handles routing after the user interacts. This command sends a string select menu:

```ts
import {
  ActionRowBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
} from "discord.js";
import { defineCommand } from "cordinate";

export default defineCommand({
  name: "choose-color",
  description: "Choose a color",
  data: new SlashCommandBuilder()
    .setName("choose-color")
    .setDescription("Choose a color"),
  async execute({ replySafe }) {
    const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId("color")
        .setPlaceholder("Choose a color")
        .addOptions(
          { label: "Blue", value: "blue" },
          { label: "Green", value: "green" },
        ),
    );

    await replySafe({ content: "Pick one:", components: [row] });
  },
});
```

Handle the selection in `src/components/select-menus/color.ts`:

```ts
import { MessageFlags } from "discord.js";
import { defineSelectMenu } from "cordinate";

export default defineSelectMenu({
  type: "select",
  customId: "color",
  async execute({ interaction, replySafe }) {
    const [color] = interaction.values;
    await replySafe({
      content: `You chose ${color}.`,
      flags: MessageFlags.Ephemeral,
    });
  },
});
```

The handler's `interaction` is Discord.js's `AnySelectMenuInteraction`, covering string, user, role, mentionable, and channel selects. All component handlers can use app-level and handler-level middleware, safe reply/defer helpers, and wildcard `customId` parameters. See the [component reference](DOCS.md#components) for buttons, modals, and entity selects.

## Commands

Export one command definition as the default from each file in `src/commands`:

```ts
import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { defineCommand } from "cordinate";

export default defineCommand({
  name: "ping",
  description: "Check bot latency",
  data: new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check bot latency"),
  async execute({ replySafe }) {
    await replySafe({ content: "Pong!", flags: MessageFlags.Ephemeral });
  },
});
```

Use nested folders to publish commands as slash-command groups. Deploy with `npx cordinate deploy --dev` or `npx cordinate deploy --prod`.

## CLI

```sh
npx cordinate init     # scaffold a bot project
npx cordinate dev      # run the app with tsx
npx cordinate build    # build the app
npx cordinate deploy --dev
```

For configuration, routing, middleware, services, events, and complete API details, continue to **[DOCS.md](DOCS.md)**.

## Prefix commands, embeds, and databases

Prefix commands are opt-in. Set a prefix and enable the message intents; `MessageContent` must also be enabled for the bot in Discord's Developer Portal:

```ts
intents: [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
],
prefix: "!",
```

Create `src/commands/profile.ts`:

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

Prefix input `!profile 123` produces `args: ["123"]`; this handler also responds to `!me`. Inject your chosen database client/adapter through `config.services.database`. Cordinate keeps database access typed and available to handlers without forcing a database vendor or managing migrations. Prefix commands use Discord.js message replies, so embeds and other supported message options work there too.
