// Managed by MahirGPT. Native capabilities of the desktop app (desktop.json): see the builder rules.
export type DesktopCapability = "files" | "shell" | "screen" | "input" | "account";
export type DesktopErrorCode =
  | "SIGNED_OUT"
  | "OFFLINE"
  | "DENIED"
  | "STOPPED"
  | "TIMEOUT"
  | "INVALID"
  | "UNAVAILABLE"
  | "NOT_FOUND"
  | "FAILED";

export class DesktopError extends Error {
  constructor(
    readonly code: DesktopErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DesktopError";
  }
}

/** "[DENIED] You denied this action." (what crosses the app's context bridge) → DesktopError. */
export function desktopError(e: unknown): DesktopError {
  if (e instanceof DesktopError) return e;
  const text = e instanceof Error ? e.message : String(e);
  const m = /\[([A-Z_]+)\]\s*(.*)$/s.exec(text);
  return new DesktopError((m?.[1] as DesktopErrorCode) ?? "FAILED", m?.[2] ?? text);
}

export type DesktopFolder = { id: string; name: string; path: string; always: boolean };
export type DesktopEntry = { name: string; kind: "file" | "dir" | "link"; size: number; mtime: string | null };
export type DesktopDisplay = { id: number; x: number; y: number; width: number; height: number; scale: number; primary: boolean };
export type ShellResult = { code: number | null; stdout: string; stderr: string; truncated: boolean; durationMs: number };

export type MahirDesktop = {
  capabilities: readonly DesktopCapability[];
  platform: "win32" | "darwin" | "linux" | "preview";
  /** True in the MahirGPT preview (sample data; commands, screenshots and input are UNAVAILABLE). */
  preview?: boolean;
  files?: {
    pickFolder(): Promise<DesktopFolder>;
    folders(): Promise<DesktopFolder[]>;
    list(folder: string, rel?: string): Promise<DesktopEntry[]>;
    stat(folder: string, rel?: string): Promise<{ kind: "file" | "dir"; size: number; mtime: string }>;
    readText(folder: string, rel: string): Promise<string>;
    readBytes(folder: string, rel: string): Promise<Uint8Array>;
    writeText(folder: string, rel: string, text: string): Promise<boolean>;
    writeBytes(folder: string, rel: string, bytes: Uint8Array): Promise<boolean>;
    mkdir(folder: string, rel: string): Promise<boolean>;
    remove(folder: string, rel: string): Promise<boolean>;
    revoke(folder: string): Promise<boolean>;
  };
  shell?: {
    pickFolder(): Promise<DesktopFolder>;
    folders(): Promise<DesktopFolder[]>;
    run(options: { command: string; args?: string[] | undefined; folder: string; cwd?: string | undefined; timeoutMs?: number | undefined }): Promise<ShellResult>;
  };
  screen?: {
    displays(): Promise<DesktopDisplay[]>;
    /** Pixels of the image are the coordinates input.move/click take, with { display }. */
    capture(options?: { display?: number | undefined }): Promise<{ png: Uint8Array; width: number; height: number; display: number }>;
  };
  input?: {
    /** x, y: pixels of that display's screenshot (default: the primary display). */
    move(x: number, y: number, display?: number | undefined): Promise<boolean>;
    click(options?: { x?: number | undefined; y?: number | undefined; display?: number | undefined; button?: "left" | "right" | "middle" | undefined; double?: boolean | undefined }): Promise<boolean>;
    type(text: string): Promise<boolean>;
    key(keys: string[]): Promise<boolean>;
    scroll(options: { dx?: number; dy?: number }): Promise<boolean>;
    session<T>(fn: () => Promise<T>, reason?: string): Promise<T>;
  };
  /** "Sign in with MahirGPT" — use it through @/lib/mahirgpt-account (getMahirAccount), not directly. */
  account?: {
    signIn(): Promise<{ id: string; email: string | null; name: string | null; insecureStorage?: boolean }>;
    user(): Promise<{ id: string; email: string | null; name: string | null; insecureStorage?: boolean } | null>;
    signOut(): Promise<boolean>;
    request(path: string, init?: { method?: "GET" | "POST"; body?: unknown }): Promise<{ status: number; data: unknown }>;
    stream(path: string, init: { method?: "GET" | "POST"; body?: unknown }, onChunk: (text: string) => void): Promise<{ status: number }>;
    abortAll(): Promise<boolean>;
  };
};

function wrap<T>(value: T): T {
  if (typeof value === "function")
    return (async (...args: unknown[]) => {
      try {
        return await (value as (...a: unknown[]) => unknown)(...args);
      } catch (e) {
        throw desktopError(e);
      }
    }) as T;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = wrap(v);
    return out as T;
  }
  return value;
}

let cached: MahirDesktop | null | undefined;

/** The desktop API with typed errors, or null when the app is not running as a desktop app. */
export function getDesktop(): MahirDesktop | null {
  if (cached !== undefined) return cached;
  const raw = (window as unknown as { mahirDesktop?: MahirDesktop }).mahirDesktop;
  cached = raw ? wrap(raw) : null;
  return cached;
}

/** PNG bytes from screen.capture() → an object URL for <img src>. */
export function pngUrl(png: Uint8Array): string {
  return URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
}
