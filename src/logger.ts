import type { LoggerLike } from "./types.js";

type Mode = "development" | "production";

const ansi = {
  reset: "\x1b[0m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  green: "\x1b[32m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
};

function timestamp() {
  const now = new Date();
  return now.toISOString().slice(11, 19);
}

function format(level: string, color: string, message: string) {
  return `${ansi.gray}${timestamp()}${ansi.reset} ${color}${level}${ansi.reset} ${message}`;
}

export function createLogger(mode: Mode = "development"): LoggerLike {
  if (mode !== "development") {
    return {
      info: () => {},
      warn: () => {},
      error: () => {},
    };
  }

  return {
    info: (message) => console.log(format("info", ansi.green, message)),
    warn: (message) => console.warn(format("warn", ansi.yellow, message)),
    error: (message) => console.error(format("error", ansi.red, message)),
  };
}

export function logStartup(logger: LoggerLike) {
  logger.info(`${ansi.cyan}Cordinate starting...${ansi.reset}`);
}
