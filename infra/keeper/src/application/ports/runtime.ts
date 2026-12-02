export interface Clock {
  now(): Promise<bigint>;
}

export type LogFields = Readonly<Record<string, string | number | bigint | boolean | null>>;

export interface Logger {
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
}
