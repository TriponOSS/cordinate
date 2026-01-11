import type {
  CommandDataBuilder,
  CommandDef,
  CommandRoute,
} from "./types.js";
import { SlashCommandBuilder, SlashCommandSubcommandBuilder } from "discord.js";

export function buildCommandData(def: CommandDef): CommandDataBuilder {
  if (def.buildData) {
    return def.buildData();
  }
  if (def.data) {
    return def.data;
  }
  return new SlashCommandBuilder().setName(def.name).setDescription(def.description);
}

export function coerceSubcommand(
  def: CommandDef,
  route: CommandRoute,
): SlashCommandSubcommandBuilder {
  const data = buildCommandData(def);
  if (data instanceof SlashCommandSubcommandBuilder) {
    return data;
  }
  const sub = new SlashCommandSubcommandBuilder()
    .setName(route.name)
    .setDescription(def.description);
  return sub;
}

export function makeGroupDescription(group: string) {
  return `${group} commands`;
}
