// Managed by MahirGPT (read-only): "Sign in with MahirGPT" for this desktop app.
// - getMahirAccount(): null outside the desktop app (or when desktop.json lacks "account").
// - account.signIn() opens the browser to approve; tokens stay in the app shell, never in this page.
// - account.chat.send(): a full Tanya AI answer (the user's models, web search, memory, chats), paid
//   with the user's coins. account.device.start(): lets Tanya AI use this computer, one approved
//   action at a time (files in chosen folders, commands, screenshots, mouse/keyboard).
import { DesktopError, desktopError, getDesktop, type MahirDesktop } from "@/lib/mahir-desktop";

export type MahirUser = { id: string; email: string | null; name: string | null; insecureStorage?: boolean };
export type MahirModel = { id: string; name: string; featured: boolean; context: number | null };
export type MahirMe = { user: MahirUser; coins: number | null; app: { id: string; name: string }; models: MahirModel[] };
export type ChatSummary = { id: string; title: string; updated_at: string; model: string | null };
export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  model: string | null;
  created_at: string;
  coins: number | null;
  error: boolean;
};
export type AskOption = { label: string; description?: string; recommended?: boolean };
export type AskCard = {
  requestId: string;
  questions: Array<{ question: string; header?: string; multi_select?: boolean; options: AskOption[] }>;
  expiresAt: string | null;
};
export type ChatStep = { id: string; kind?: string; label?: string; live?: string; detail?: string; status?: string };
export type ChatEvent = { type: string; [key: string]: unknown };
export type SendInput = {
  /** Continue this chat; omit for a new chat (the id comes back in the result). */
  conversationId?: string | null;
  message: string;
  /** A model id from me().models. */
  model: string;
  /** "fast" | "balanced" | "deep" (default: the user's default). */
  mode?: string;
  /** Data URLs of images the user attached. */
  images?: string[];
  webSearch?: boolean;
  /** false: Tanya AI may not use this computer in this answer. */
  useComputer?: boolean;
};
export type SendOptions = {
  /** The answer so far (full) and the new piece (delta). */
  onText?: (full: string, delta: string) => void;
  /** Work steps (searching, reading, using the computer…), updated in place by id. */
  onStep?: (step: ChatStep) => void;
  /** A question card: show it and answer with account.chat.answer(card.requestId, …). */
  onAsk?: (card: AskCard) => void;
  /** Every other event of the stream (sources, files, tasks…). */
  onEvent?: (event: ChatEvent) => void;
  /** Called with the run id as soon as the answer starts (for account.chat.stop). */
  onStart?: (runId: string) => void;
};
export type SendResult = {
  conversationId: string | null;
  text: string;
  coins: number;
  balance: number | null;
  runId: string | null;
  stopped: boolean;
};
export type DeviceActionEvent = {
  id: string;
  action: string;
  reason: string;
  args: Record<string, unknown>;
  status: "waiting" | "running" | "done" | "denied" | "error";
  result?: string | undefined;
  /** Screenshot sent to the AI (data URL), for showing in the app. */
  image?: string | undefined;
};
export type DeviceHandle = { deviceId: string; stop: () => void; refresh: () => Promise<void> };

type Account = NonNullable<MahirDesktop["account"]>;
const META = "␞";
const DEVICE_CAPS = ["files", "shell", "screen", "input"];

export class MahirAccountError extends Error {
  constructor(readonly code: string, message: string, readonly status = 0) {
    super(message);
    this.name = "MahirAccountError";
  }
}

function fail(status: number, data: unknown, fallback: string): never {
  const d = (data && typeof data === "object" ? data : {}) as { error?: string; message?: string };
  if (status === 401) throw new MahirAccountError("SIGNED_OUT", d.message || "Sign in with your MahirGPT account again.", status);
  if (status === 402) throw new MahirAccountError("INSUFFICIENT_COINS", d.message || "Not enough coins. Top up at mahirgpt.com/wallet.", status);
  throw new MahirAccountError(d.error || "FAILED", d.message || fallback, status);
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : text.slice(0, Math.floor(max * 0.7)) + "\n… [cut " + (text.length - max) + " characters] …\n" + text.slice(-Math.floor(max * 0.3));
}

async function shrinkScreenshot(png: Uint8Array): Promise<{ data: string; width: number; height: number; scale: number }> {
  const blob = new Blob([png as BlobPart], { type: "image/png" });
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new MahirAccountError("FAILED", "Could not prepare the screenshot.");
  ctx.drawImage(bmp, 0, 0, w, h);
  const scale = bmp.width / w;
  bmp.close();
  let data = canvas.toDataURL("image/jpeg", 0.8);
  if (data.length > 1_900_000) data = canvas.toDataURL("image/jpeg", 0.55);
  return { data, width: w, height: h, scale };
}

function createAccount(desktop: MahirDesktop, api: Account) {
  let deviceId: string | null = null;

  async function request<T>(path: string, init?: { method?: "GET" | "POST"; body?: unknown }): Promise<{ status: number; data: T }> {
    try {
      return (await api.request(path, init)) as { status: number; data: T };
    } catch (e) {
      const err = desktopError(e);
      // The app checks the session before sending: when it ended (signed out here, or the user
      // signed the app out on mahirgpt.com) that is the same answer as the server's 401, so every
      // caller handles it in one place (errors become SIGNED_OUT, the device loop stops).
      if (err.code === "SIGNED_OUT") return { status: 401, data: { error: "SIGNED_OUT", message: err.message } as T };
      throw new MahirAccountError(err.code, err.message);
    }
  }

  async function getJson<T>(path: string, fallback: string): Promise<T> {
    const r = await request<T>(path, { method: "GET" });
    if (r.status !== 200) fail(r.status, r.data, fallback);
    return r.data;
  }

  async function postJson<T>(path: string, body: unknown, fallback: string): Promise<T> {
    const r = await request<T>(path, { method: "POST", body });
    if (r.status !== 200) fail(r.status, r.data, fallback);
    return r.data;
  }

  async function streamText(path: string, init: { method?: "GET" | "POST"; body?: unknown }, onChunk: (t: string) => void): Promise<number> {
    try {
      const r = await api.stream(path, init, onChunk);
      if (r.status === 401) throw new MahirAccountError("SIGNED_OUT", "Sign in with your MahirGPT account again.", 401);
      return r.status;
    } catch (e) {
      if (e instanceof MahirAccountError) throw e;
      const err = desktopError(e);
      throw new MahirAccountError(err.code, err.message);
    }
  }

  async function compact(conversationId: string, model: string): Promise<void> {
    let ok = false;
    let buf = "";
    const status = await streamText(
      "/api/chat-compact",
      { method: "POST", body: { conversation_id: conversationId, model, trigger: "pre_turn" } },
      (t) => {
        buf += t;
        if (buf.indexOf('"type":"result"') !== -1) ok = true;
      },
    );
    if (status !== 200 || !ok) throw new MahirAccountError("COMPACT_FAILED", "Could not summarize the earlier messages of this chat.");
  }

  async function send(input: SendInput, opts: SendOptions = {}): Promise<SendResult> {
    const lang = (document.documentElement.lang || navigator.language || "en").slice(0, 2);
    const body: Record<string, unknown> = {
      conversation_id: input.conversationId || undefined,
      message: input.message,
      model: input.model,
      mode: input.mode,
      images: input.images && input.images.length ? input.images : undefined,
      webSearch: input.webSearch === false ? "off" : "auto",
      ui_lang: lang === "id" ? "id" : "en",
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      desktop_device: deviceId || undefined,
      computer: input.useComputer === false ? false : undefined,
    };
    let start = await request<{ run_id?: string; error?: string; message?: string }>("/api/chat-runs/start", { method: "POST", body });
    if (start.status === 409 && start.data && start.data.error === "COMPACT_REQUIRED" && input.conversationId) {
      opts.onStep?.({ id: "compact", kind: "compact", label: "Summarizing earlier messages", status: "running" });
      await compact(input.conversationId, input.model);
      opts.onStep?.({ id: "compact", kind: "compact", label: "Summarized earlier messages", status: "done" });
      start = await request("/api/chat-runs/start", { method: "POST", body: { ...body, skip_compact: true } });
    }
    if (start.status !== 200 || !start.data || !start.data.run_id) fail(start.status, start.data, "Could not start the answer.");
    const runId = start.data.run_id as string;
    opts.onStart?.(runId);

    const result: SendResult = { conversationId: input.conversationId || null, text: "", coins: 0, balance: null, runId, stopped: false };
    let buf = "";
    let bytes = 0;
    let finished = false;
    const enc = new TextEncoder();
    const addText = (t: string) => {
      if (!t) return;
      result.text += t;
      opts.onText?.(result.text, t);
    };
    const handleMeta = (m: ChatEvent) => {
      if (m.type === "meta" && typeof m.conversation_id === "string") result.conversationId = m.conversation_id;
      else if (m.type === "step" && m.step && typeof m.step === "object") opts.onStep?.(m.step as ChatStep);
      else if (m.type === "ask_user" && typeof m.request_id === "string" && Array.isArray(m.questions))
        opts.onAsk?.({ requestId: m.request_id, questions: m.questions as AskCard["questions"], expiresAt: typeof m.expires_at === "string" ? m.expires_at : null });
      else if (m.type === "done") {
        finished = true;
        if (typeof m.coins_charged === "number") result.coins = m.coins_charged;
        if (typeof m.coin_balance === "number") result.balance = m.coin_balance;
      }
      opts.onEvent?.(m);
    };
    const onChunk = (t: string) => {
      bytes += enc.encode(t).length;
      buf += t;
      for (;;) {
        const a = buf.indexOf(META);
        if (a === -1) break;
        const b = buf.indexOf(META, a + 1);
        if (b === -1) break;
        addText(buf.slice(0, a));
        const raw = buf.slice(a + 1, b);
        buf = buf.slice(b + 1);
        try {
          handleMeta(JSON.parse(raw) as ChatEvent);
        } catch {
          /* not an event */
        }
      }
      if (buf.indexOf(META) === -1) {
        addText(buf);
        buf = "";
      }
    };
    // The answer keeps running on the server; if the link drops, read on from the last byte.
    for (let attempt = 0; attempt < 6 && !finished; attempt++) {
      let status = 0;
      try {
        status = await streamText("/api/chat-runs/stream?run=" + encodeURIComponent(runId) + "&from=" + bytes, { method: "GET" }, onChunk);
      } catch (e) {
        if (e instanceof MahirAccountError && e.code === "SIGNED_OUT") throw e;
      }
      if (status === 499) {
        result.stopped = true;
        break;
      }
      if (finished || status === 404 || status === 410) break;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
    if (buf) addText(buf.split(META)[0] || "");
    return result;
  }

  // ---------- this computer as a device for Tanya AI ----------
  const scales = new Map<number, number>();

  async function folders(): Promise<Array<{ id: string; name: string; path: string }>> {
    const src = desktop.files || desktop.shell;
    return src ? await src.folders() : [];
  }

  async function folderId(name: unknown): Promise<string> {
    const list = await folders();
    const wanted = String(name || "").trim().toLowerCase();
    const f =
      list.find((x) => x.name.toLowerCase() === wanted) ||
      list.find((x) => x.path.toLowerCase().endsWith(wanted)) ||
      (list.length === 1 ? list[0] : undefined);
    if (!f) throw new DesktopError("NOT_FOUND", list.length ? "Unknown folder. Allowed folders: " + list.map((x) => x.name).join(", ") + "." : "No folder is allowed yet: use pick_folder.");
    return f.id;
  }

  async function execute(action: string, a: Record<string, unknown>): Promise<{ content: string; image?: string }> {
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v));
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const display = a.display === undefined ? undefined : num(a.display);
    switch (action) {
      case "list_folders": {
        const list = await folders();
        return { content: list.length ? list.map((f) => "- " + f.name + " (" + f.path + ")").join("\n") : "No folder is allowed yet." };
      }
      case "pick_folder": {
        const src = desktop.files || desktop.shell;
        if (!src) throw new DesktopError("UNAVAILABLE", "This app cannot use folders.");
        const f = await src.pickFolder();
        await hello();
        return { content: "The user allowed the folder " + f.name + " (" + f.path + ")." };
      }
      case "list": {
        if (!desktop.files) throw new DesktopError("UNAVAILABLE", "This app cannot read files.");
        const entries = await desktop.files.list(await folderId(a.folder), str(a.path) || undefined);
        const lines = entries.slice(0, 500).map((e) => (e.kind === "dir" ? "[dir]  " : "[file] ") + e.name + (e.kind === "file" ? " (" + e.size + " B)" : ""));
        return { content: (lines.join("\n") || "(empty)") + (entries.length > 500 ? "\n… and " + (entries.length - 500) + " more" : "") };
      }
      case "read": {
        if (!desktop.files) throw new DesktopError("UNAVAILABLE", "This app cannot read files.");
        return { content: clip(await desktop.files.readText(await folderId(a.folder), str(a.path)), 100_000) };
      }
      case "write": {
        if (!desktop.files) throw new DesktopError("UNAVAILABLE", "This app cannot write files.");
        await desktop.files.writeText(await folderId(a.folder), str(a.path), str(a.content));
        return { content: "Saved " + str(a.path) + " (" + str(a.content).length + " characters)." };
      }
      case "run": {
        if (!desktop.shell) throw new DesktopError("UNAVAILABLE", "This app cannot run commands.");
        const r = await desktop.shell.run({
          command: str(a.command),
          args: Array.isArray(a.args) ? a.args.map((x) => String(x)) : [],
          folder: await folderId(a.folder),
          cwd: str(a.cwd) || undefined,
        });
        return {
          content: clip(
            "exit code " + r.code + " (" + r.durationMs + " ms)" + (r.stdout ? "\nstdout:\n" + r.stdout : "") + (r.stderr ? "\nstderr:\n" + r.stderr : "") + (r.truncated ? "\n(output was cut by the app)" : ""),
            60_000,
          ),
        };
      }
      case "screenshot": {
        if (!desktop.screen) throw new DesktopError("UNAVAILABLE", "This app cannot take screenshots.");
        const shot = await desktop.screen.capture(display === undefined ? undefined : { display });
        const small = await shrinkScreenshot(shot.png);
        scales.set(shot.display, small.scale);
        scales.set(-1, small.scale);
        return { content: "Screenshot of display " + shot.display + ": " + small.width + "×" + small.height + " pixels.", image: small.data };
      }
      case "click":
      case "double_click":
      case "move": {
        if (!desktop.input) throw new DesktopError("UNAVAILABLE", "This app cannot control the mouse.");
        const k = scales.get(display === undefined ? -1 : display) || 1;
        const x = Math.round(num(a.x) * k);
        const y = Math.round(num(a.y) * k);
        if (action === "move") await desktop.input.move(x, y, display);
        else await desktop.input.click({ x, y, display, double: action === "double_click", button: (str(a.button) || "left") as "left" | "right" | "middle" });
        return { content: (action === "move" ? "Moved" : "Clicked") + " at " + x + ", " + y + " on the screen." };
      }
      case "type": {
        if (!desktop.input) throw new DesktopError("UNAVAILABLE", "This app cannot type.");
        await desktop.input.type(str(a.text));
        return { content: "Typed " + str(a.text).length + " characters." };
      }
      case "key": {
        if (!desktop.input) throw new DesktopError("UNAVAILABLE", "This app cannot press keys.");
        const keys = Array.isArray(a.keys) ? a.keys.map((x) => String(x)) : [];
        await desktop.input.key(keys);
        return { content: "Pressed " + keys.join("+") + "." };
      }
      case "scroll": {
        if (!desktop.input) throw new DesktopError("UNAVAILABLE", "This app cannot scroll.");
        await desktop.input.scroll({ dx: num(a.dx) || 0, dy: num(a.dy) || 0 });
        return { content: "Scrolled." };
      }
      default:
        throw new DesktopError("INVALID", "Unknown action " + action + ".");
    }
  }

  let helloName = "";
  async function hello(): Promise<string> {
    const caps = desktop.capabilities.filter((c) => DEVICE_CAPS.indexOf(c) !== -1);
    const list = await folders().catch(() => []);
    const r = await postJson<{ device_id: string }>(
      "/api/app/device/hello",
      { name: helloName, platform: desktop.platform, capabilities: caps, folders: list.map((f) => ({ name: f.name })) },
      "Could not offer this computer to Tanya AI.",
    );
    deviceId = r.device_id;
    return r.device_id;
  }

  async function startDevice(opts: {
    /** Name shown to the user in Tanya AI (e.g. the computer's name). */
    name?: string;
    /** Every action, while it waits, runs and when it ends — show it in the app. */
    onAction?: (e: DeviceActionEvent) => void;
    /** Optional in-app confirmation before the native dialog; false = the user said no. */
    confirm?: (e: DeviceActionEvent) => Promise<boolean>;
    /** The session ended (signed out elsewhere). */
    onSignedOut?: () => void;
  } = {}): Promise<DeviceHandle> {
    helloName = (opts.name || (desktop.platform === "darwin" ? "Mac" : desktop.platform === "win32" ? "Windows PC" : "Linux PC")).slice(0, 60);
    let running = true;
    const id = await hello();
    void (async () => {
      let failures = 0;
      while (running) {
        let cmd: { id: string; action: string; args: Record<string, unknown> } | null = null;
        try {
          const r = await request<{ command: { id: string; action: string; args: Record<string, unknown> } | null }>(
            "/api/app/device/next?device=" + encodeURIComponent(deviceId || id),
            { method: "GET" },
          );
          if (r.status === 401) {
            running = false;
            opts.onSignedOut?.();
            break;
          }
          if (r.status === 404) {
            await hello();
            continue;
          }
          cmd = r.status === 200 && r.data ? r.data.command : null;
          failures = 0;
        } catch (e) {
          if (e instanceof MahirAccountError && e.code === "SIGNED_OUT") {
            running = false;
            opts.onSignedOut?.();
            break;
          }
          failures++;
          await new Promise((res) => setTimeout(res, Math.min(30_000, 2000 * failures)));
          continue;
        }
        if (!cmd || !running) continue;
        const args = cmd.args || {};
        const evt: DeviceActionEvent = { id: cmd.id, action: cmd.action, reason: String(args.reason || ""), args, status: "waiting" };
        opts.onAction?.({ ...evt });
        let status: "done" | "denied" | "error" = "done";
        let content = "";
        let code: string | undefined;
        let image: string | undefined;
        try {
          if (opts.confirm && !(await opts.confirm({ ...evt }))) {
            status = "denied";
            content = "The user said no in the app.";
          } else {
            opts.onAction?.({ ...evt, status: "running" });
            const out = await execute(cmd.action, args);
            content = out.content;
            image = out.image;
          }
        } catch (e) {
          const err = desktopError(e);
          status = err.code === "DENIED" || err.code === "STOPPED" ? "denied" : "error";
          code = err.code;
          content = err.message;
        }
        opts.onAction?.({ ...evt, status, result: content, image });
        await request("/api/app/device/result", { method: "POST", body: { id: cmd.id, status, content, code, image } }).catch(() => undefined);
      }
    })();
    return {
      deviceId: id,
      stop: () => {
        running = false;
        deviceId = null;
      },
      refresh: async () => {
        await hello();
      },
    };
  }

  return {
    signIn: async (): Promise<MahirUser> => {
      try {
        return (await api.signIn()) as MahirUser;
      } catch (e) {
        const err = desktopError(e);
        throw new MahirAccountError(err.code, err.message);
      }
    },
    signOut: async (): Promise<void> => {
      await api.signOut();
    },
    /** The signed-in user, or null. */
    user: async (): Promise<MahirUser | null> => (await api.user()) as MahirUser | null,
    /** Profile, coins and the models the user can pick. */
    me: () => getJson<MahirMe>("/api/app/me", "Could not load your account."),
    chats: {
      list: async (query?: string): Promise<ChatSummary[]> =>
        (await getJson<{ chats: ChatSummary[] }>("/api/app/chats" + (query ? "?q=" + encodeURIComponent(query) : ""), "Could not load your chats.")).chats,
      get: (id: string) => getJson<{ chat: { id: string; title: string }; messages: ChatMessage[] }>("/api/app/chats?id=" + encodeURIComponent(id), "Could not open this chat."),
    },
    chat: {
      send,
      /** Stops the answer that is running (run id from onStart or the result). */
      stop: async (runId: string): Promise<void> => {
        await postJson("/api/chat-runs/cancel", { run_id: runId }, "Could not stop the answer.").catch(() => undefined);
        await api.abortAll().catch(() => undefined);
      },
      /** Answers a question card: one entry per question with the chosen option labels. */
      answer: async (requestId: string, answers: Array<{ question_index: number; selected: string[]; other?: string | null }> | null): Promise<void> => {
        await postJson(
          "/api/ask-user",
          answers ? { request_id: requestId, action: "answer", answers, via: "card" } : { request_id: requestId, action: "skip", via: "card" },
          "Could not send the answer.",
        );
      },
    },
    device: {
      start: startDevice,
      /** The device id while started (sent with chat.send so its own computer needs no extra card). */
      id: () => deviceId,
    },
  };
}

export type MahirAccount = ReturnType<typeof createAccount>;

let cached: MahirAccount | null | undefined;

/** The MahirGPT account API of this desktop app, or null (website, preview without account, or no "account" in desktop.json). */
export function getMahirAccount(): MahirAccount | null {
  if (cached !== undefined) return cached;
  const desktop = getDesktop();
  cached = desktop && desktop.account ? createAccount(desktop, desktop.account) : null;
  return cached;
}
