import { MessageFlags } from "discord.js";
import type { BaseContext, LoggerLike, Middleware } from "./types.js";

export function composeMiddleware<TContext>(
  middleware: Middleware<TContext>[],
  handler: (ctx: TContext) => Promise<void>,
) {
  return async (ctx: TContext) => {
    let index = -1;
    const dispatch = async (i: number): Promise<void> => {
      if (i <= index) {
        throw new Error("next() called multiple times");
      }
      index = i;
      const fn = i === middleware.length ? handler : middleware[i];
      if (!fn) return;
      await fn(ctx, () => dispatch(i + 1));
    };
    await dispatch(0);
  };
}

export function errorBoundary(logger: LoggerLike): Middleware<BaseContext> {
  return async (ctx, next) => {
    try {
      await next();
    } catch (error) {
      logger.error(
        `Handler failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      await ctx.replySafe({
        content: "Something went wrong.",
        flags: MessageFlags.Ephemeral,
      });
    }
  };
}
