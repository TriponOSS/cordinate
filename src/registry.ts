import type {
  ButtonDef,
  CommandDef,
  CommandRoute,
  EventDef,
  ModalDef,
  PrefixCommandDef,
  SelectMenuDef,
} from "./types.js";

export type CommandEntry = {
  def: CommandDef;
  route: CommandRoute;
};

export type ComponentPattern<T> = {
  pattern: string;
  def: T;
};

export class Registry {
  commands = new Map<string, CommandEntry>();
  prefixCommands = new Map<string, PrefixCommandDef>();
  events = new Map<string, EventDef[]>();
  buttons = new Map<string, ButtonDef>();
  buttonPatterns: ComponentPattern<ButtonDef>[] = [];
  modals = new Map<string, ModalDef>();
  modalPatterns: ComponentPattern<ModalDef>[] = [];
  selectMenus = new Map<string, SelectMenuDef>();
  selectMenuPatterns: ComponentPattern<SelectMenuDef>[] = [];

  registerCommand(entry: CommandEntry) {
    this.commands.set(entry.route.key, entry);
  }

  registerPrefixCommand(def: PrefixCommandDef) {
    this.prefixCommands.set(def.name.toLowerCase(), def);
    for (const alias of def.aliases ?? []) {
      this.prefixCommands.set(alias.toLowerCase(), def);
    }
  }

  registerEvent(event: EventDef) {
    const existing = this.events.get(event.name) ?? [];
    existing.push(event);
    this.events.set(event.name, existing);
  }

  registerButton(def: ButtonDef) {
    if (def.customId.includes("*")) {
      this.buttonPatterns.push({ pattern: def.customId, def });
      return;
    }
    this.buttons.set(def.customId, def);
  }

  registerModal(def: ModalDef) {
    if (def.customId.includes("*")) {
      this.modalPatterns.push({ pattern: def.customId, def });
      return;
    }
    this.modals.set(def.customId, def);
  }

  registerSelectMenu(def: SelectMenuDef) {
    if (def.customId.includes("*")) {
      this.selectMenuPatterns.push({ pattern: def.customId, def });
      return;
    }
    this.selectMenus.set(def.customId, def);
  }
}
