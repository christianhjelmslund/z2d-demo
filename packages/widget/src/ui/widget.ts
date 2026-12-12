// The widget shell: owns the shadow root, the floating card, the minimised
// bubble, theming, the invite and consent views. After consent it hands the
// card to the lazy session chunk through a small UiHost interface.

import { warn } from "./log";
import type { WidgetConfig } from "./config";
import { deriveTheme } from "./color";
import { icons } from "./icons";
import { createOrb, ORB_CSS, type Orb } from "./orb";
import { isSnoozed, snooze, clearSnooze } from "./storage";
import { BASE_CSS } from "./styles";
import { motion, tokenCss } from "./tokens";
import type { UiHost } from "./types";
import { loadSessionChunk } from "./lazy";

type View = "hidden" | "invite" | "consent" | "profile" | "session";

const HOST_TAG = "z2d-widget";
const COMPLETED_SNOOZE_DAYS = 180;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reducedMotion = () => {
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};
const narrow = () => {
  try {
    return matchMedia("(max-width: 520px)").matches;
  } catch {
    return false;
  }
};
export class Widget {
  private host: HTMLElement;
  private shadow: ShadowRoot;
  private dock: HTMLElement;
  private card: HTMLElement;
  private bubble: HTMLButtonElement;
  private badge: HTMLElement;
  private live: HTMLElement;
  private bubbleOrb: Orb;
  private view: View = "hidden";
  private minimized = false;
  private session: { end(): void } | null = null;
  private profile: Record<string, string> = {};
  private autoTimer: number | undefined;
  private busy: Promise<void> = Promise.resolve();

  constructor(private config: WidgetConfig) {
    this.host = document.createElement(HOST_TAG);
    this.host.id = "z2d-root"; // stable hook for hosts (the landing page checks it)
    // Inline !important beats host-page rules aimed at our element.
    this.host.setAttribute("style", "all: initial !important; display: contents !important;");
    this.shadow = this.host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = tokenCss() + BASE_CSS + ORB_CSS;

    this.dock = document.createElement("div");
    this.dock.className = "dock";
    this.dock.hidden = true;

    this.card = document.createElement("section");
    this.card.className = "card";
    this.card.tabIndex = -1;
    this.card.setAttribute("role", "dialog");
    this.card.setAttribute("aria-modal", "false");
    this.card.hidden = true;

    this.bubble = document.createElement("button");
    this.bubble.className = "bubble";
    this.bubble.type = "button";
    this.bubble.hidden = true;
    this.bubbleOrb = createOrb("md");
    this.badge = document.createElement("span");
    this.badge.className = "badge";
    this.bubble.append(this.bubbleOrb.el, this.badge);
    this.bubble.addEventListener("click", () => this.expand());

    this.live = document.createElement("div");
    this.live.className = "sr";
    this.live.setAttribute("aria-live", "polite");

    this.dock.append(this.card, this.bubble, this.live);
    this.shadow.append(style, this.dock);

    this.dock.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !this.card.hidden) {
        e.stopPropagation();
        this.minimize();
      }
    });

    if (config.color) this.theme(config.color);
    this.attach();

    if (config.demo) this.queue(() => this.toLauncher());
    if (config.delay !== null && !this.snoozed()) {
      this.autoTimer = window.setTimeout(() => this.show(), config.delay);
    }
  }

  // ------------------------------------------------------------------ API

  show(opts: { force?: boolean } = {}): void {
    clearTimeout(this.autoTimer);
    if (!opts.force && this.snoozed()) return;
    if (this.view !== "hidden") {
      if (this.minimized) this.expand();
      return;
    }
    this.queue(async () => {
      this.view = "invite";
      this.dock.hidden = false;
      this.renderInvite(false);
      await this.enterCard();
    });
  }

  hide(): void {
    clearTimeout(this.autoTimer);
    if (this.view === "hidden") return;
    this.queue(() => this.close());
  }

  theme(color: string): void {
    const t = deriveTheme(color);
    if (!t) {
      warn("theme: not a CSS colour:", color);
      return;
    }
    const s = this.host.style;
    s.setProperty("--z2d-accent", t.accent);
    s.setProperty("--z2d-w-on-accent", t.onAccent);
    s.setProperty("--z2d-color-accent-text", t.accentText);
    s.setProperty("--z2d-color-focus-ring", `color-mix(in oklab, ${t.accent} 32%, transparent)`);
  }

  /** Forget "Not now" (handy for demos and testing). */
  reset(): void {
    clearSnooze(this.config.projectId);
  }

  // ------------------------------------------------------------------ views

  private renderInvite(focus: boolean): void {
    const { feature, reward, minutes, mode } = this.config;
    const voice = mode === "voice";
    this.card.setAttribute("aria-labelledby", "z2d-title");
    this.card.setAttribute("aria-describedby", "z2d-desc");
    this.swap((v) => {
      const orb = createOrb("sm");
      const thing = feature ? esc(feature) : "this page";
      // The reward leads when there is one: it's why people say yes.
      const title = reward ? `Get <span class="em">${esc(reward)}</span>` : `Got ${minutes} minutes?`;
      const desc = voice
        ? reward ? `For a ${minutes}-minute chat about ${thing}.` : `Chat with us about ${thing}.`
        : `${reward ? `For ${minutes} minutes of` : "Try a few"} quick tasks on ${thing}.`;
      v.innerHTML = `
        <div class="stack">
          <div class="invite-head">
            <span class="orb-slot"></span>
            <div class="invite-text">
              <h2 class="title" id="z2d-title">${title}</h2>
              <p class="body" id="z2d-desc">${desc}</p>
            </div>
            <button class="icon-btn" type="button" data-act="min" aria-label="Minimise">${icons.chevronDown}</button>
          </div>
          <p class="meta">${voice ? `${icons.mic} Voice chat` : `${icons.pointer} No mic needed`} · no sign-up · stop any time</p>
          <div class="row actions">
            <button class="btn btn-primary" type="button" data-act="start" data-autofocus>${voice ? "Start chat" : "Start"} <span class="arrow">${icons.arrow}</span></button>
            <button class="btn btn-ghost" type="button" data-act="later">Not now</button>
          </div>
        </div>`;
      v.querySelector(".orb-slot")!.replaceWith(orb.el);
      this.trackPointer(v, orb);
      this.on(v, { min: () => this.minimize(), start: () => this.toConsent(), later: () => this.notNow() });
    }, { focus });
  }

  private toConsent(): void {
    // Warm the session chunk while the person reads.
    loadSessionChunk(this.config.base).catch(() => {});
    const voice = this.config.mode === "voice";
    const thing = this.config.feature ? esc(this.config.feature) : "this page";
    this.view = "consent";
    this.card.setAttribute("aria-labelledby", "z2d-title");
    this.card.removeAttribute("aria-describedby");
    this.swap((v) => {
      const orb = createOrb("sm", "listening");
      // Keep this honest: say only what the product actually does.
      v.innerHTML = `
        <div class="stack">
          <div class="consent-head">
            <span class="orb-slot"></span>
            <div class="invite-text">
              <h2 class="title" id="z2d-title">Before we start</h2>
              <p class="body">Help us improve ${thing}.${this.config.reward ? ` You get <span class="em">${esc(this.config.reward)}</span> when you finish.` : ""}</p>
            </div>
          </div>
          <ul class="points">
            <li><span class="ic">${voice ? icons.mic : icons.pointer}</span><span>We record ${voice ? "<strong>your voice</strong> and " : ""}<strong>your clicks on this page</strong>, only during this session.</span></li>
            <li><span class="ic">${icons.sparkle}</span><span>AI turns it into a summary for the team. It's only used to improve ${thing}.</span></li>
            <li><span class="ic">${icons.shield}</span><span>We don't want to know who you are. <strong>Stop any time.</strong></span></li>
          </ul>
          ${voice ? `<p class="meta">Your browser will ask to use your microphone.</p>` : ""}
          <div class="row actions">
            <button class="btn btn-ghost" type="button" data-act="back">Back</button>
            <button class="btn btn-primary" type="button" data-act="go" data-autofocus>${voice ? icons.mic : ""} Start</button>
          </div>
        </div>`;
      v.querySelector(".orb-slot")!.replaceWith(orb.el);
      this.trackPointer(v, orb);
      this.on(v, {
        back: () => {
          this.view = "invite";
          this.renderInvite(true);
        },
        go: () => void this.afterConsent(),
      });
    });
  }

  /** data-ask: the profile step lives in the lazy chunk (prefetched at consent). */
  private async afterConsent(): Promise<void> {
    if (!this.config.ask.length) return this.startSession();
    try {
      const chunk = await loadSessionChunk(this.config.base);
      if (this.view !== "consent") return;
      this.view = "profile";
      chunk.mountProfile(this.uiHost(), (p) => {
        this.profile = p;
        void this.startSession();
      });
    } catch {
      void this.startSession(); // shows the load error
    }
  }

  private async startSession(): Promise<void> {
    this.view = "session";
    this.card.setAttribute("aria-label", "Interview");
    this.card.removeAttribute("aria-labelledby");
    this.swap((v) => {
      const orb = createOrb("lg", "thinking");
      v.innerHTML = `<div class="stack center"><span class="orb-slot"></span><p class="body">Getting ready…</p></div>`;
      v.querySelector(".orb-slot")!.replaceWith(orb.el);
    }, { focus: false });
    this.card.focus({ preventScroll: true });
    try {
      const chunk = await loadSessionChunk(this.config.base);
      if (this.view !== "session") return;
      this.session = chunk.mountSession(this.uiHost());
    } catch (err) {
      warn("session failed to load", err);
      this.swap((v) => {
        v.innerHTML = `<div class="stack"><h2 class="title">Couldn't start</h2><p class="body">Please try again later.</p><div class="row actions"><button class="btn btn-primary" type="button" data-act="x" data-autofocus>Close</button></div></div>`;
        this.on(v, { x: () => this.hide() });
      });
    }
  }

  private notNow(): void {
    this.rest(this.config.snoozeDays);
  }

  private snoozed(): boolean {
    return !this.config.demo && isSnoozed(this.config.projectId);
  }

  /** Done with the invite or session: snooze and close, or in demo mode fall back to the launcher. */
  private rest(days: number): void {
    if (this.config.demo) {
      this.queue(() => this.toLauncher());
      return;
    }
    snooze(this.config.projectId, days);
    this.hide();
  }

  /** Demo mode: end anything running and sit as the launcher bubble, ready to open a fresh invite. */
  private async toLauncher(): Promise<void> {
    try {
      this.session?.end();
    } catch (err) {
      warn(err);
    }
    this.session = null;
    this.dock.hidden = false;
    await this.exitCard();
    this.view = "invite";
    this.renderInvite(false);
    this.minimized = true;
    this.bubble.setAttribute("aria-label", `Open invite${this.config.reward ? `: ${this.config.reward}` : ""}`);
    this.setBubbleBadge(this.config.reward ? esc(this.config.reward) : "");
    this.dock.dataset.min = "";
    if (this.bubble.hidden) {
      this.bubble.hidden = false;
      this.pop(this.bubble);
    }
  }

  // ------------------------------------------------------------------ minimise

  minimize(): void {
    if (this.minimized || this.view === "hidden") return;
    this.queue(async () => {
      this.minimized = true;
      const label =
        this.view === "session" ? "Open interview (in progress)" : `Open invite${this.config.reward ? `: ${this.config.reward}` : ""}`;
      this.bubble.setAttribute("aria-label", label);
      if (this.view !== "session") this.setBubbleBadge(this.config.reward ? esc(this.config.reward) : "");
      const hadFocus = this.shadow.activeElement !== null;
      await this.exitCard();
      this.dock.dataset.min = "";
      this.bubble.hidden = false;
      this.pop(this.bubble);
      if (hadFocus) this.bubble.focus({ preventScroll: true });
    });
  }

  private expand(): void {
    if (!this.minimized) return;
    this.queue(async () => {
      this.minimized = false;
      this.bubble.hidden = true;
      delete this.dock.dataset.min;
      await this.enterCard();
      (this.card.querySelector<HTMLElement>("[data-autofocus]") ?? this.card).focus({ preventScroll: true });
    });
  }

  setBubbleBadge(html: string): void {
    this.badge.innerHTML = html;
  }

  // ------------------------------------------------------------------ plumbing

  /**
   * Frameworks that hydrate or re-render <body> (React, Turbo…) may drop
   * nodes they don't own. Re-attach whenever that happens.
   */
  private attach(): void {
    const put = () => {
      try {
        if (!this.host.isConnected) (document.body ?? document.documentElement).appendChild(this.host);
        if (document.body && observed !== document.body) {
          observed = document.body;
          mo.observe(document.body, { childList: true });
        }
      } catch (err) {
        warn(err);
      }
    };
    let observed: HTMLElement | null = null;
    const mo = new MutationObserver(put);
    mo.observe(document.documentElement, { childList: true });
    put();
  }

  private async close(): Promise<void> {
    this.view = "hidden";
    try {
      this.session?.end();
    } catch (err) {
      warn(err);
    }
    this.session = null;
    if (this.minimized) {
      await this.fadeOut(this.bubble);
      this.bubble.hidden = true;
      this.minimized = false;
      delete this.dock.dataset.min;
    } else {
      await this.exitCard();
    }
    this.dock.hidden = true;
  }

  private uiHost(): UiHost {
    const self = this;
    return {
      config: this.config,
      profile: this.profile,
      shadow: this.shadow,
      icons,
      motion,
      createOrb,
      swap: (build, opts) => this.swap(build, opts),
      announce: (m) => this.announce(m),
      minimize: () => this.minimize(),
      get minimized() {
        return self.minimized;
      },
      bubbleOrb: this.bubbleOrb,
      setBubbleBadge: (h) => this.setBubbleBadge(h),
      finish: ({ completed }) => {
        this.session = null;
        this.rest(completed ? COMPLETED_SNOOZE_DAYS : this.config.snoozeDays);
      },
    };
  }

  /** Serialise show/hide/minimise so rapid calls never interleave animations. */
  private queue(fn: () => void | Promise<void>): void {
    this.busy = this.busy.then(fn).catch((err) => warn(err));
  }

  private announce(message: string): void {
    this.live.textContent = "";
    requestAnimationFrame(() => (this.live.textContent = message));
  }

  private on(root: HTMLElement, actions: Record<string, () => void>): void {
    root.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
      const fn = btn && actions[btn.dataset.act!];
      if (fn) fn();
    });
  }

  /** The orb watches the pointer while it's over the card. */
  private trackPointer(view: HTMLElement, orb: Orb): void {
    view.addEventListener("pointermove", (e) => {
      const r = orb.el.getBoundingClientRect();
      const span = 160;
      orb.look((e.clientX - (r.left + r.width / 2)) / span, (e.clientY - (r.top + r.height / 2)) / span);
    });
    view.addEventListener("pointerleave", () => orb.look(null));
  }

  private swap(build: (view: HTMLElement) => void, opts: { focus?: boolean; className?: string } = {}): HTMLElement {
    const card = this.card;
    const visible = !card.hidden && card.isConnected;
    const from = visible ? card.getBoundingClientRect().height : 0;
    const view = document.createElement("div");
    view.className = `view ${opts.className ?? ""} ${visible ? "enter" : ""}`;
    build(view);
    card.replaceChildren(view);
    if (visible && !reducedMotion()) {
      const to = card.getBoundingClientRect().height;
      if (Math.abs(to - from) > 1) {
        card.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: motion.slow, easing: motion.easeOut });
      }
    }
    if (visible && opts.focus !== false) {
      view.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    }
    return view;
  }

  private async enterCard(): Promise<void> {
    const card = this.card;
    card.hidden = false;
    const reduce = reducedMotion();
    const sheet = narrow();
    const from = reduce
      ? { opacity: 0 }
      : sheet
        ? { opacity: 1, transform: "translateY(100%)" }
        : { opacity: 0, transform: "translateY(16px) scale(0.94)" };
    const a = card.animate([from, { opacity: 1, transform: "none" }], {
      duration: reduce ? motion.fast : motion.pop,
      easing: reduce ? "linear" : motion.easeOut,
    });
    const orb = card.querySelector<HTMLElement>(".orb");
    if (orb && !reduce) this.pop(orb, 80);
    const kids = card.querySelectorAll<HTMLElement>(".view > .stack > *");
    if (!reduce)
      kids.forEach((k, i) =>
        k.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], {
          duration: motion.slow,
          delay: 90 + i * 45,
          easing: motion.easeOut,
          fill: "backwards",
        }),
      );
    await a.finished.catch(() => {});
  }

  private async exitCard(): Promise<void> {
    const card = this.card;
    if (card.hidden) return;
    const reduce = reducedMotion();
    const to = reduce
      ? { opacity: 0 }
      : narrow()
        ? { opacity: 1, transform: "translateY(100%)" }
        : { opacity: 0, transform: "translateY(12px) scale(0.96)" };
    const a = card.animate([{ opacity: 1, transform: "none" }, to], {
      duration: reduce ? motion.fast : motion.base,
      easing: motion.easeIn,
      fill: "forwards",
    });
    await a.finished.catch(() => {});
    card.hidden = true;
    a.cancel();
  }

  private pop(el: HTMLElement, delay = 0): void {
    if (reducedMotion()) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: motion.fast });
      return;
    }
    el.animate([{ transform: "scale(0.3)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], {
      duration: motion.pop,
      delay,
      easing: motion.easePop,
      fill: "backwards",
    });
  }

  private async fadeOut(el: HTMLElement): Promise<void> {
    const a = el.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.6)" }], {
      duration: reducedMotion() ? motion.fast : motion.base,
      easing: motion.easeIn,
      fill: "forwards",
    });
    await a.finished.catch(() => {});
    a.cancel();
  }
}
