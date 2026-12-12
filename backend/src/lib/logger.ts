export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogMeta = Record<string, unknown>;

export interface Logger {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
}

type LogSink = Pick<Console, 'debug' | 'info' | 'warn' | 'error'>;

const SENSITIVE_KEY = /password|token|cookie|authorization|secret|email/i;
const REDACTED = '[REDACTED]';
const MAX_REDACTION_DEPTH = 6;

/**
 * Copies metadata, replacing values whose key looks sensitive.
 *
 * This is a safety net, not permission to log secrets: the request logger never
 * passes a body, cookie or email in the first place. It exists so one careless
 * `logger.info('...', { password })` in a future feature cannot put a credential
 * into a log file. The caller's object is not mutated.
 */
function redact(value: unknown, depth: number): unknown {
  if (depth > MAX_REDACTION_DEPTH) {
    return '[TRUNCATED]';
  }

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Buffer.isBuffer(value)) {
    return '[BUFFER]';
  }

  if (value instanceof Error) {
    return { name: value.name, message: value.message };
  }

  if (typeof value === 'object' && value !== null) {
    const result: Record<string, unknown> = {};

    for (const [key, child] of Object.entries(value)) {
      result[key] = SENSITIVE_KEY.test(key) ? REDACTED : redact(child, depth + 1);
    }

    return result;
  }

  return value;
}

export function redactLogMeta(meta: LogMeta): LogMeta {
  return redact(meta, 0) as LogMeta;
}

const SEVERITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/**
 * Minimal structured logger.
 *
 * It writes one JSON object per line so log output stays machine-readable without
 * adding a logging dependency this early. Replace it with a dedicated logger
 * (for example pino) once log shipping or sampling is required.
 */
export function createLogger(level: LogLevel, sink: LogSink = console): Logger {
  const threshold = SEVERITY[level];

  const write = (entryLevel: LogLevel, message: string, meta?: LogMeta): void => {
    if (SEVERITY[entryLevel] < threshold) {
      return;
    }

    const line = JSON.stringify({
      level: entryLevel,
      time: new Date().toISOString(),
      message,
      ...redactLogMeta(meta ?? {}),
    });

    sink[entryLevel](line);
  };

  return {
    debug: (message, meta) => write('debug', message, meta),
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
  };
}
