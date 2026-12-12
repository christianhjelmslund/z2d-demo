// Bolo widget loader.
//
//   <script>window.z2d=window.z2d||function(){(z2d.q=z2d.q||[]).push(arguments)}</script>
//   <script src=".../z2d.js" data-project="acme" data-color="#ff5a36" async></script>
//
// window.z2d is a command function. Calls made before this file loads are
// queued by the stub above and replayed here (the Mixpanel pattern):
//
//   z2d("show")                       show the invite (respects "Not now")
//   z2d("show", { force: true })      show even if snoozed
//   z2d("hide")                       close everything (ends a running session)
//   z2d("theme", { color: "#ff5a36" }) re-tint, any CSS colour
//   z2d("reset")                      forget "Not now"
//
// Everything runs in a shadow root; nothing here may throw into the host page.

import { readConfig, type WidgetConfig } from "./ui/config";
import { Widget } from "./ui/widget";

type Args = [command?: unknown, arg?: unknown];
interface Z2D {
  (...args: Args): void;
  q?: ArrayLike<unknown>[];
  loaded?: boolean;
}

declare global {
  interface Window {
    z2d?: Z2D;
  }
}

function boot(config: WidgetConfig): void {
  let widget: Widget | null = null;
  const pending: Args[] = [];

  const run = (cmd: unknown, arg: unknown) => {
    if (!widget) return void pending.push([cmd, arg]);
    const opts = (arg && typeof arg === "object" ? arg : {}) as Record<string, unknown>;
    switch (cmd) {
      case "show":
        return widget.show({ force: opts.force === true });
      case "hide":
        return widget.hide();
      case "theme":
        if (typeof opts.color === "string") widget.theme(opts.color);
        else console.warn('[z2d] theme needs { color: "<css colour>" }');
        return;
      case "reset":
        return widget.reset();
      default:
        console.warn("[z2d] unknown command:", cmd);
    }
  };

  const api: Z2D = (cmd?: unknown, arg?: unknown) => {
    try {
      run(cmd, arg);
    } catch (err) {
      console.warn("[z2d]", err);
    }
  };
  api.loaded = true;

  const queued = window.z2d?.q ?? [];
  window.z2d = api;
  for (const call of Array.from(queued)) api(...(Array.from(call) as Args));

  const mount = () => {
    try {
      widget = new Widget(config);
      for (const [c, a] of pending.splice(0)) api(c, a);
    } catch (err) {
      console.warn("[z2d] failed to mount", err);
    }
  };
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
}

try {
  if (!window.z2d?.loaded) boot(readConfig());
} catch (err) {
  console.warn("[z2d] failed to start", err);
}
