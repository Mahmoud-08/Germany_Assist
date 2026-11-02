// A tiny logger: one line per event, "time LEVEL message {json data}", easy to grep.
// The output function is injectable so tests can capture the lines.
export type Level = 'info' | 'warn' | 'error';

export interface Logger {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
}

export function createLogger(
  write: (line: string) => void = (line) => console.log(line),
  now: () => Date = () => new Date(),
): Logger {
  const emit =
    (level: Level) => (message: string, data?: Record<string, unknown>) => {
      const tail = data ? ` ${JSON.stringify(data)}` : '';
      write(`${now().toISOString()} ${level.toUpperCase()} ${message}${tail}`);
    };
  return { info: emit('info'), warn: emit('warn'), error: emit('error') };
}
