#!/usr/bin/env node
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let cwd = root;
try {
  cwd = process.cwd();
} catch {
  // If the shell cwd was deleted, fall back to repo root.
  cwd = root;
}
const command = process.argv[2];
const args = process.argv.slice(3);
const noColor = args.includes("--no-color");
const bold = "\x1b[1m";
const dim = "\x1b[2m";

const colors = {
  reset: "\x1b[0m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  gray: "\x1b[90m",
};

function paint(color, text) {
  if (noColor) return text;
  return `${color}${text}${colors.reset}`;
}

function run(cmd, cmdArgs) {
  const child = spawn(cmd, cmdArgs, { stdio: "inherit" });
  child.on("exit", (code) => process.exit(code ?? 1));
}

function assertExists(filePath, hint) {
  if (!fs.existsSync(filePath)) {
    console.error(`${filePath} not found. ${hint}`);
    process.exit(1);
  }
}

function usage() {
  console.log("Usage: cordinate <dev|start|build|deploy|init> [args]");
}

const tsxPath = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const tsupPath = path.join(root, "node_modules", "tsup", "dist", "cli.mjs");
const entryPath = path.join(cwd, "src", "index.ts");
const distPath = path.join(cwd, "dist", "index.js");
const deployPath = path.join(cwd, "src", "deploy.ts");

switch (command) {
  case "dev":
    assertExists(tsxPath, "Install dependencies first.");
    assertExists(entryPath, "Expected src/index.ts in the app.");
    run("node", [tsxPath, entryPath, ...args]);
    break;
  case "start":
    assertExists(distPath, "Build the app before starting.");
    run("node", [distPath, ...args]);
    break;
  case "build":
    assertExists(tsupPath, "Install dependencies first.");
    assertExists(entryPath, "Expected src/index.ts in the app.");
    run("node", [
      tsupPath,
      entryPath,
      "--dts",
      "--format",
      "esm",
      "--target",
      "es2022",
      ...args,
    ]);
    break;
  case "deploy":
    assertExists(tsxPath, "Install dependencies first.");
    assertExists(deployPath, "Expected src/deploy.ts in the app.");
    run("node", [tsxPath, deployPath, ...args]);
    break;
  case "init":
    await initProject();
    break;
  default:
    usage();
    process.exit(command ? 1 : 0);
}

async function initProject() {
  console.log(paint(colors.cyan, "Welcome to Cordinate"));
  console.log(
    paint(colors.gray, "This will scaffold a new Discord bot project."),
  );
  const rl = readline.createInterface({ input, output });
  let projectName = "cordinate-bot";
  let useComponents = true;
  let installDeps = true;
  try {
    projectName = await promptText(rl, "Project name", "cordinate-bot");
    useComponents = await promptConfirm(
      rl,
      "Include components (buttons/modals/select menus)",
      true,
    );
    installDeps = await promptConfirm(rl, "Install dependencies now", true);
  } catch (error) {
    if (error && typeof error === "object" && "name" in error) {
      if (error.name === "AbortError") {
        console.log(paint(colors.yellow, "Aborted. No changes made."));
        rl.close();
        return;
      }
    }
    rl.close();
    throw error;
  }
  rl.close();
  const targetDir = path.resolve(cwd, projectName);

  if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).length > 0) {
    console.error("Target directory exists and is not empty.");
    process.exit(1);
  }

  fs.mkdirSync(targetDir, { recursive: true });
  fs.mkdirSync(path.join(targetDir, "src", "commands"), { recursive: true });
  fs.mkdirSync(path.join(targetDir, "src", "events"), { recursive: true });
  if (useComponents) {
    fs.mkdirSync(path.join(targetDir, "src", "components", "buttons"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(targetDir, "src", "components", "modals"), {
      recursive: true,
    });
    fs.mkdirSync(path.join(targetDir, "src", "components", "select-menus"), {
      recursive: true,
    });
  }

  writeFile(
    path.join(targetDir, "package.json"),
    JSON.stringify(
      {
        name: projectName,
        private: true,
        type: "module",
        scripts: {
          dev: "cordinate dev",
          build: "cordinate build",
          start: "cordinate start",
          "deploy:dev": "cordinate deploy --dev",
          "deploy:prod": "cordinate deploy --prod",
        },
        dependencies: {
          cordinate: "^0.1.0",
          "discord.js": "^14.15.3",
        },
        devDependencies: {
          typescript: "^5.5.4",
        },
      },
      null,
      2,
    ) + "\n",
  );

  writeFile(
    path.join(targetDir, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ES2022",
          moduleResolution: "Bundler",
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          resolveJsonModule: true,
          outDir: "dist",
        },
        include: ["src"],
      },
      null,
      2,
    ) + "\n",
  );

  writeFile(
    path.join(targetDir, "src", "app.config.ts"),
    `import { GatewayIntentBits } from "discord.js";
import { defineConfig } from "cordinate";
import path from "node:path";

export default defineConfig({
  token: process.env.DISCORD_TOKEN ?? "",
  clientId: process.env.DISCORD_CLIENT_ID ?? "",
  devGuildId: process.env.DISCORD_DEV_GUILD_ID,
  rootDir: path.resolve("."),
  mode: process.env.NODE_ENV === "production" ? "production" : "development",
  intents: [GatewayIntentBits.Guilds],
  routing: { namespace: true },
});
`,
  );

  writeFile(
    path.join(targetDir, "src", "index.ts"),
    `import { createCordinateApp } from "cordinate";
import config from "./app.config.js";

await createCordinateApp(config);
`,
  );

  writeFile(
    path.join(targetDir, "src", "commands", "ping.ts"),
    `import { MessageFlags, SlashCommandBuilder } from "discord.js";
import { defineCommand } from "cordinate";

export default defineCommand({
  name: "ping",
  description: "Check if the bot is alive",
  data: new SlashCommandBuilder().setName("ping").setDescription("Check latency"),
  async execute({ replySafe }) {
    await replySafe({ content: "Pong!", flags: MessageFlags.Ephemeral });
  },
});
`,
  );

  writeFile(
    path.join(targetDir, "src", "events", "ready.ts"),
    `import { defineEvent } from "cordinate";

export default defineEvent({
  name: "clientReady",
  execute(client) {
    const tag = "user" in client ? client.user?.tag : "client";
    console.log(\`Ready as \${tag}\`);
  },
});
`,
  );

  if (useComponents) {
    writeFile(
      path.join(targetDir, "src", "components", "buttons", "verify.ts"),
      `import {
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";
import { defineButton } from "cordinate";

export default defineButton({
  type: "button",
  customId: "verify",
  async execute({ interaction }) {
    const modal = new ModalBuilder()
      .setCustomId("verify:input")
      .setTitle("Verification");

    const input = new TextInputBuilder()
      .setCustomId("code")
      .setLabel("Enter any text")
      .setStyle(TextInputStyle.Short);

    const row = new ActionRowBuilder<TextInputBuilder>().addComponents(input);
    modal.addComponents(row);

    await interaction.showModal(modal);
  },
});
`,
    );

    writeFile(
      path.join(targetDir, "src", "components", "modals", "verify.ts"),
      `import { MessageFlags } from "discord.js";
import { defineModal } from "cordinate";

export default defineModal({
  type: "modal",
  customId: "verify:input",
  async execute({ interaction, replySafe }) {
    const value = interaction.fields.getTextInputValue("code");
    await replySafe({
      content: \`Thanks! You entered: \${value}\`,
      flags: MessageFlags.Ephemeral,
    });
  },
});
`,
    );

    writeFile(
      path.join(targetDir, "src", "components", "select-menus", "color.ts"),
      `import { MessageFlags } from "discord.js";
import { defineSelectMenu } from "cordinate";

export default defineSelectMenu({
  type: "select",
  customId: "color",
  async execute({ interaction, replySafe }) {
    const [color] = interaction.values;
    await replySafe({
      content: \`You selected \${color}.\`,
      flags: MessageFlags.Ephemeral,
    });
  },
});
`,
    );
  }

  writeFile(
    path.join(targetDir, "src", "deploy.ts"),
    `import { REST, Routes } from "discord.js";
import { buildCommandPayloads } from "cordinate";
import config from "./app.config.js";

const args = new Set(process.argv.slice(2));
const isDev = args.has("--dev");
const isProd = args.has("--prod");

if (!isDev && !isProd) {
  console.error("Use --dev or --prod");
  process.exit(1);
}

if (!config.token || !config.clientId) {
  console.error("Missing DISCORD_TOKEN or DISCORD_CLIENT_ID");
  process.exit(1);
}

if (isDev && !config.devGuildId) {
  console.error("Missing DISCORD_DEV_GUILD_ID for dev deploy");
  process.exit(1);
}

const rest = new REST({ version: "10" }).setToken(config.token);
const payloads = await buildCommandPayloads(config);

const route = isDev
  ? Routes.applicationGuildCommands(config.clientId, config.devGuildId)
  : Routes.applicationCommands(config.clientId);

await rest.put(route, { body: payloads });
console.log(\`Deployed \${payloads.length} commands.\`);
`,
  );

  console.log(paint(colors.green, `Created ${projectName}.`));
  console.log("Next steps:");
  console.log(`  cd ${projectName}`);
  if (!installDeps) {
    console.log("  npm install");
  }
  console.log("  npm run deploy:dev");
  console.log("  npm run dev");

  if (installDeps) {
    console.log(paint(colors.yellow, "Installing dependencies..."));
    await runInDir("npm", ["install"], targetDir);
  }
}

function writeFile(filePath, contents) {
  fs.writeFileSync(filePath, contents, "utf8");
}

function runInDir(cmd, cmdArgs, workdir) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, cmdArgs, { stdio: "inherit", cwd: workdir });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

function formatQuestion(text) {
  if (noColor) return text;
  return `${bold}${colors.green}${text}${colors.reset}`;
}

function formatHint(text) {
  if (noColor) return text;
  return `${dim}${colors.gray}${text}${colors.reset}`;
}

async function promptText(rl, label, defaultValue) {
  const suffix = defaultValue ? ` (${defaultValue})` : "";
  const prompt = `${label}${suffix} > `;
  const promptText = formatQuestion(`? ${label}`) + formatHint(suffix) + " > ";
  const answer = (await rl.question(promptText)).trim();
  const value = answer || defaultValue || "";
  return value;
}

async function promptConfirm(rl, label, defaultValue) {
  const hint = defaultValue ? "(Y/n)" : "(y/N)";
  const promptText =
    formatQuestion(`? ${label}`) + " " + formatHint(hint) + " > ";
  const answer = (await rl.question(promptText)).trim().toLowerCase();
  const value =
    answer === "" ? defaultValue : !(answer === "n" || answer === "no");
  return value;
}
