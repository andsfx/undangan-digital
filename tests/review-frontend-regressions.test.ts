import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { it, type TestContext } from "node:test";
import ts from "typescript";
import * as guestUtils from "../lib/dashboard/guest-utils";
import * as listFilters from "../lib/dashboard/list-filters";
import * as queueUtils from "../lib/dashboard/send-queue-utils";
import * as whatsapp from "../lib/dashboard/whatsapp";
import * as guestName from "../lib/invitation/guest-name";
import * as format from "../lib/invitation/format";
import * as contrast from "../lib/invitation/contrast";
import * as themes from "../lib/invitation/themes";
import * as csv from "../lib/dashboard/csv";
import { compressImageFile, PHOTO_UPLOAD_OPTIONS } from "../lib/client/image-compress";

function replaceGlobal(t: TestContext, name: string, value: unknown) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  });
}

class Bitmap {
  width = 1600;
  height = 1600;
  closed = false;
  closeCount = 0;
  close() { this.closed = true; this.closeCount += 1; }
}

function imageBrowser(t: TestContext, failEncoding = false) {
  const bitmap = new Bitmap();
  let draws = 0;
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({
      clearRect() {},
      drawImage(image: Bitmap) {
        assert.equal(image.closed, false, "resize must not reuse a closed bitmap");
        draws += 1;
      },
    }),
    toBlob(callback: (blob: Blob | null) => void, type: string) {
      if (failEncoding) throw new Error("encode failed");
      callback(new Blob([new Uint8Array(canvas.width * canvas.height)], { type }));
    },
  };
  replaceGlobal(t, "ImageBitmap", Bitmap);
  replaceGlobal(t, "HTMLImageElement", class {});
  replaceGlobal(t, "createImageBitmap", async () => bitmap);
  replaceGlobal(t, "document", { createElement: () => canvas });
  return { bitmap, draws: () => draws };
}

it("large photos can shrink more than once before releasing their bitmap", async (t) => {
  const browser = imageBrowser(t);
  const file = new File([new Uint8Array(3 * 1024 * 1024)], "photo.jpg", { type: "image/jpeg" });
  const result = await compressImageFile(file, PHOTO_UPLOAD_OPTIONS);
  assert.ok(browser.draws() > 1);
  assert.ok(result.file.size <= PHOTO_UPLOAD_OPTIONS.maxBytes!);
  assert.ok(result.width < 1600);
  assert.equal(browser.bitmap.closeCount, 1);
});

it("compression releases its bitmap when encoding fails", async (t) => {
  const browser = imageBrowser(t, true);
  const file = new File([new Uint8Array(3 * 1024 * 1024)], "photo.jpg", { type: "image/jpeg" });
  await assert.rejects(compressImageFile(file, PHOTO_UPLOAD_OPTIONS), /encode failed/);
  assert.equal(browser.bitmap.closeCount, 1);
});

it("a photo already within the limits releases its bitmap without drawing", async (t) => {
  const browser = imageBrowser(t);
  const file = new File(["small"], "photo.jpg", { type: "image/jpeg" });
  const result = await compressImageFile(file, PHOTO_UPLOAD_OPTIONS);
  assert.equal(result.file, file);
  assert.equal(browser.draws(), 0);
  assert.equal(browser.bitmap.closeCount, 1);
});

interface VNode { type: unknown; props: Record<string, unknown>; key?: string }

function nodes(value: unknown): VNode[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as VNode;
  return [node, ...nodes(node.props.children)];
}

function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).join("");
  if (value && typeof value === "object" && "props" in value) return textOf((value as VNode).props.children);
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function findNode(tree: unknown, predicate: (node: VNode) => boolean): VNode {
  const found = nodes(tree).find(predicate);
  assert.ok(found, "expected component element");
  return found;
}

/** Run the actual component handlers without a DOM or React's automatic form reset. */
function componentHarness(path: string, exportName: string, actions: Record<string, unknown> = {}) {
  const states = new Map<number, unknown>();
  const effects = new Map<number, readonly unknown[] | undefined>();
  const actionStates: unknown[] = [];
  let cursor = 0;
  let actionIndex = 0;
  let pendingEffects: (() => void)[] = [];
  let refreshed = 0;
  const router = { refresh: () => { refreshed += 1; } };
  const jsx = (type: unknown, props: Record<string, unknown>, key?: string) => ({ type, props, key });
  const hooks = {
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (!states.has(index)) states.set(index, typeof initial === "function" ? (initial as () => T)() : initial);
      return [states.get(index) as T, (next: T | ((previous: T) => T)) =>
        states.set(index, typeof next === "function" ? (next as (previous: T) => T)(states.get(index) as T) : next)];
    },
    useRef<T>(initial: T) {
      const index = cursor++;
      if (!states.has(index)) states.set(index, { current: initial });
      return states.get(index);
    },
    useMemo<T>(factory: () => T) { cursor++; return factory(); },
    useEffect(effect: () => void, dependencies?: readonly unknown[]) {
      const index = cursor++;
      const previous = effects.get(index);
      if (!effects.has(index) || !dependencies || dependencies.some((value, index) => !Object.is(value, previous?.[index]))) {
        effects.set(index, dependencies);
        pendingEffects.push(effect);
      }
    },
    useActionState() { cursor++; return [actionStates[actionIndex++] ?? { ok: false }, () => {}, false]; },
  };
  const modules: Record<string, unknown> = {
    react: hooks,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "next/navigation": { useRouter: () => router },
    "@/lib/dashboard/actions/guests": actions,
    "@/lib/dashboard/actions/settings": actions,
    "@/lib/dashboard/form-state": { INITIAL_ACTION_STATE: { ok: false }, INITIAL_GUEST_IMPORT_STATE: { ok: false } },
    "@/lib/dashboard/guest-utils": guestUtils,
    "@/lib/dashboard/list-filters": listFilters,
    "@/lib/dashboard/send-queue-utils": queueUtils,
    "@/lib/dashboard/whatsapp": whatsapp,
    "@/lib/dashboard/csv": csv,
    "@/lib/dashboard/preview-sync": { notifyPreviewRefresh() {} },
    "@/lib/invitation/guest-name": guestName,
    "@/lib/invitation/format": format,
    "@/lib/invitation/contrast": contrast,
    "@/lib/invitation/themes": themes,
  };
  const source = ts.transpileModule(readFileSync(resolve(path), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const compiledModule = { exports: {} as Record<string, (props: Record<string, unknown>) => unknown> };
  new Function("require", "module", "exports", source)((name: string) => {
    if (name in modules) return modules[name];
    if (name.startsWith("@/components/") || name.startsWith("./")) return new Proxy({}, { get: (_target, key) => key });
    throw new Error(`Unexpected dependency: ${name}`);
  }, compiledModule, compiledModule.exports);
  return {
    actionStates,
    render(props: Record<string, unknown>) { cursor = 0; actionIndex = 0; return compiledModule.exports[exportName](props); },
    flushEffects() { const current = pendingEffects; pendingEffects = []; for (const effect of current) effect(); },
    refreshed: () => refreshed,
  };
}

const guest = {
  id: "guest-one", name: "Ani", title: "ibu", slug: "ani", phone: "081234567890",
  seats: 2, category: "keluarga", delivery: "belum_dikirim", sent_at: null, first_opened_at: null,
  eventIds: [], hasRsvp: false,
};
const baseProps = {
  invitationId: "invitation-one", invitationSlug: "a-b", couple: "A & B",
  baseUrl: "https://invitation.invalid", events: [], templates: whatsapp.defaultWhatsappTemplates(),
  templatesUnavailable: false, canEdit: true,
};

it("a blocked queue popup preserves the active guest and recovery link without marking sent", async (t) => {
  replaceGlobal(t, "window", { open: () => null });
  let marks = 0;
  const harness = componentHarness("app/dashboard/[invitationId]/guests/send-queue.tsx", "SendQueue", {
    markSent: async () => { marks++; return { ok: true }; },
  });
  const props = { ...baseProps, guests: [guest], onCloseAction() {} };
  const initial = harness.render(props);
  const send = findNode(initial, (node) => node.type === "button" && textOf(node).includes("Kirim WA &"));
  (send.props.onClick as () => void)();
  await new Promise(setImmediate);
  const blocked = harness.render(props);
  assert.equal(marks, 0);
  assert.equal(harness.refreshed(), 0);
  assert.ok(textOf(blocked).includes("Sisa antrean: 1"));
  assert.equal(findNode(blocked, (node) => node.type === "a").props.href?.toString().startsWith("https://wa.me/"), true);
});

it("a successful queue popup can mark sent and advance", async (t) => {
  const openedWindow = { opener: {} as unknown };
  replaceGlobal(t, "window", { open: () => openedWindow });
  let marks = 0;
  const harness = componentHarness("app/dashboard/[invitationId]/guests/send-queue.tsx", "SendQueue", {
    markSent: async () => { marks++; return { ok: true }; },
  });
  const props = { ...baseProps, guests: [guest], onCloseAction() {} };
  const send = findNode(harness.render(props), (node) => node.type === "button" && textOf(node).includes("Kirim WA &"));
  (send.props.onClick as () => void)();
  await new Promise(setImmediate);
  assert.equal(marks, 1);
  assert.equal(openedWindow.opener, null);
  assert.ok(textOf(harness.render(props)).includes("Antrean selesai."));
});

it("retrying a blocked queue marks only the guest whose popup finally opens", async (t) => {
  let popupAllowed = false;
  replaceGlobal(t, "window", { open: () => popupAllowed ? { opener: {} } : null });
  const marked: string[] = [];
  const harness = componentHarness("app/dashboard/[invitationId]/guests/send-queue.tsx", "SendQueue", {
    markSent: async (_state: unknown, form: FormData) => { marked.push(String(form.get("guest_id"))); return { ok: true }; },
  });
  const props = { ...baseProps, guests: [guest, { ...guest, id: "guest-two", name: "Budi" }], onCloseAction() {} };
  const send = () => {
    const button = findNode(harness.render(props), (node) => node.type === "button" && textOf(node).includes("Kirim WA &"));
    (button.props.onClick as () => void)();
  };
  send();
  await new Promise(setImmediate);
  assert.deepEqual(marked, []);
  popupAllowed = true;
  send();
  await new Promise(setImmediate);
  const next = harness.render(props);
  assert.deepEqual(marked, [guest.id]);
  assert.ok(textOf(next).includes("Ibu Budi"));
  assert.ok(!nodes(next).some((node) => node.type === "a" && textOf(node).includes("Buka WhatsApp untuk tamu ini")));
});

it("a blocked individual WhatsApp popup offers recovery and does not mark sent", async (t) => {
  replaceGlobal(t, "window", { open: () => null });
  let marks = 0;
  const harness = componentHarness("app/dashboard/[invitationId]/guests/guests-manager.tsx", "GuestsManager", {
    markSent: async () => { marks++; return { ok: true }; },
  });
  const props = { ...baseProps, allGuests: [guest], filter: "semua", defaultTitle: "ibu" };
  const send = findNode(harness.render(props), (node) => node.type === "button" && textOf(node).includes("Kirim WA"));
  (send.props.onClick as () => void)();
  await new Promise(setImmediate);
  const blocked = harness.render(props);
  assert.equal(marks, 0);
  assert.equal(harness.refreshed(), 0);
  assert.ok(nodes(blocked).some((node) => node.type === "a" && textOf(node).includes("Buka WhatsApp untuk tamu ini")));
});

it("an individual popup retry marks sent once and clears its recovery link", async (t) => {
  let popupAllowed = false;
  const openedWindow = { opener: {} as unknown };
  replaceGlobal(t, "window", { open: () => popupAllowed ? openedWindow : null });
  let marks = 0;
  const harness = componentHarness("app/dashboard/[invitationId]/guests/guests-manager.tsx", "GuestsManager", {
    markSent: async () => { marks++; return { ok: true }; },
  });
  const props = { ...baseProps, allGuests: [guest], filter: "semua", defaultTitle: "ibu" };
  const send = () => {
    const button = findNode(harness.render(props), (node) => node.type === "button" && textOf(node).includes("Kirim WA"));
    (button.props.onClick as () => void)();
  };
  send();
  await new Promise(setImmediate);
  assert.equal(marks, 0);
  popupAllowed = true;
  send();
  await new Promise(setImmediate);
  assert.equal(marks, 1);
  assert.equal(openedWindow.opener, null);
  assert.equal(harness.refreshed(), 1);
  assert.ok(!nodes(harness.render(props)).some((node) => node.type === "a" && textOf(node).includes("Buka WhatsApp untuk tamu ini")));
});

function themeProps() {
  const palette = themes.themePreset("boarding-pass");
  return {
    ...baseProps, slug: "a-b", status: "draft", themeKey: palette.key, colors: palette.colors,
    sections: [], sectionOrder: ["cover"], sectionVisibility: {}, dressCodeEnabled: true,
    dressCodeText: "Old note", dressCodeColors: [], liveStreamEnabled: false, liveStreamUrl: null,
    musicEnabled: true, musicTrackPath: null, rsvpDeadline: null, guestTitleDefault: "ibu",
    allowGuestMessage: true, settingsError: null,
  };
}

function themeHarness(t: TestContext) {
  replaceGlobal(t, "window", { addEventListener() {}, removeEventListener() {} });
  const harness = componentHarness("app/dashboard/[invitationId]/theme/theme-form.tsx", "ThemeForm");
  const props = themeProps();
  const render = () => harness.render(props);
  render();
  harness.flushEffects();
  const change = (name: string, value: string | boolean) => {
    const tree = render();
    const input = findNode(tree, (node) => node.props.name === name || node.props.id === name);
    if (typeof value === "boolean") (input.props.onCheckedChange as (checked: boolean) => void)(value);
    else (input.props.onChange as (event: unknown) => void)({ target: { value } });
    const form = findNode(tree, (node) => node.type === "form" && typeof node.props.onSubmit === "function");
    (form.props.onChange as () => void)();
  };
  const submit = () => {
    const form = findNode(render(), (node) => node.type === "form" && typeof node.props.onSubmit === "function");
    (form.props.onSubmit as () => void)();
  };
  const finish = (result: unknown) => {
    harness.actionStates[0] = result;
    render();
    harness.flushEffects();
    return render();
  };
  return { harness, render, change, submit, finish };
}

it("theme validation errors preserve controlled text, unchecked toggles, and discard behavior", (t) => {
  const { render, change, submit, finish } = themeHarness(t);
  change("dress_code_text", "New unsaved note");
  change("dress_code_enabled", false);
  change("live_stream_enabled", true);
  change("live_stream_url", "");
  change("music_enabled", false);
  change("allow_guest_message", false);
  change("guest_title_default", "keluarga");
  change("rsvp_deadline", "2027-04-01");
  submit();
  const failed = finish({ ok: false, fieldErrors: { live_stream_url: "Required" } });
  assert.equal(findNode(failed, (node) => node.props.name === "dress_code_text").props.value, "New unsaved note");
  assert.equal(findNode(failed, (node) => node.props.id === "dress_code_enabled").props.checked, false);
  assert.equal(findNode(failed, (node) => node.props.id === "live_stream_enabled").props.checked, true);
  assert.equal(findNode(failed, (node) => node.props.id === "music_enabled").props.checked, false);
  assert.equal(findNode(failed, (node) => node.props.id === "allow_guest_message").props.checked, false);
  assert.equal(findNode(failed, (node) => node.props.name === "rsvp_deadline").props.value, "2027-04-01");
  assert.equal(findNode(failed, (node) => node.props.name === "guest_title_default").props.value, "keluarga");
  const saveBar = findNode(failed, (node) => node.type === "StickySaveBar");
  assert.equal(saveBar.props.visible, true);
  (saveBar.props.onDiscard as () => void)();
  const discarded = render();
  assert.equal(findNode(discarded, (node) => node.props.name === "dress_code_text").props.value, "Old note");
  assert.equal(findNode(discarded, (node) => node.props.id === "dress_code_enabled").props.checked, true);
  assert.equal(findNode(discarded, (node) => node.type === "StickySaveBar").props.visible, false);
});

it("successful theme saves keep the accepted values and discard baseline while refreshed props are still old", (t) => {
  const { harness, render, change, submit, finish } = themeHarness(t);
  change("dress_code_text", "Saved note");
  change("dress_code_enabled", false);
  change("guest_title_default", "keluarga");
  change("color_bg", "#fff7ee");
  submit();
  const saved = finish({ ok: true, message: "Saved" });
  assert.equal(findNode(saved, (node) => node.props.name === "dress_code_text").props.value, "Saved note");
  assert.equal(findNode(saved, (node) => node.type === "StickySaveBar").props.visible, false);
  assert.equal(harness.refreshed(), 1);
  change("dress_code_text", "Another unsaved note");
  change("color_bg", "#ffffff");
  const dirty = render();
  const saveBar = findNode(dirty, (node) => node.type === "StickySaveBar");
  assert.equal(saveBar.props.visible, true);
  (saveBar.props.onDiscard as () => void)();
  const discarded = render();
  assert.equal(findNode(discarded, (node) => node.props.name === "dress_code_text").props.value, "Saved note");
  assert.equal(findNode(discarded, (node) => node.props.id === "dress_code_enabled").props.checked, false);
  assert.equal(findNode(discarded, (node) => node.props.name === "guest_title_default").props.value, "keluarga");
  assert.equal(findNode(discarded, (node) => node.props.name === "color_bg").props.value, "#fff7ee");
});

it("a database failure keeps theme edits for the next submission", (t) => {
  const { harness, change, submit, finish } = themeHarness(t);
  change("dress_code_text", "Retry this note");
  change("rsvp_deadline", "");
  submit();
  const failed = finish({ ok: false, message: "Database unavailable" });
  assert.equal(harness.refreshed(), 0);
  assert.equal(findNode(failed, (node) => node.props.name === "dress_code_text").props.value, "Retry this note");
  assert.equal(findNode(failed, (node) => node.props.name === "rsvp_deadline").props.value, "");
  submit();
  const saved = finish({ ok: true, message: "Saved" });
  assert.equal(findNode(saved, (node) => node.props.name === "dress_code_text").props.value, "Retry this note");
  assert.equal(findNode(saved, (node) => node.type === "StickySaveBar").props.visible, false);
});
