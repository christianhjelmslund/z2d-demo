// Optional profile questions (data-ask), shown after consent. Every answer is optional.
// Lives in the lazy chunk to keep the loader small.

import type { UiHost } from "../types";
import { ensurePanelStyles } from "./panel";

const AGES = ["18–24", "25–34", "35–44", "45–54", "55+"];

export function mountProfile(host: UiHost, done: (profile: Record<string, string>) => void): void {
  ensurePanelStyles(host);
  const { ask } = host.config;
  host.swap((v) => {
    const age = ask.includes("age")
      ? `<div class="field"><p class="label" id="z2d-age">Age</p><div class="chips" role="group" aria-labelledby="z2d-age">${AGES.map(
          (a) => `<button class="chip-sm" type="button" data-age="${a}" aria-pressed="false">${a}</button>`,
        ).join("")}</div></div>`
      : "";
    const role = ask.includes("role")
      ? `<div class="field"><label class="label" for="z2d-role">Your role</label><input class="input" id="z2d-role" maxlength="40" autocomplete="off" placeholder="e.g. Product designer"></div>`
      : "";
    v.innerHTML = `
      <div class="stack">
        <div class="invite-text">
          <h2 class="title" id="z2d-title">A bit about you</h2>
          <p class="body">Optional. It helps us read the results.</p>
        </div>
        ${age}${role}
        <div class="row actions">
          <button class="btn btn-ghost" type="button" data-act="skip">Skip</button>
          <button class="btn btn-primary" type="button" data-act="next" data-autofocus>Continue <span class="arrow">${host.icons.arrow}</span></button>
        </div>
      </div>`;
    v.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      const chip = t.closest<HTMLElement>("[data-age]");
      if (chip) {
        const on = chip.getAttribute("aria-pressed") !== "true";
        v.querySelectorAll("[data-age]").forEach((c) => c.setAttribute("aria-pressed", "false"));
        chip.setAttribute("aria-pressed", String(on));
        return;
      }
      const act = t.closest<HTMLElement>("[data-act]")?.dataset.act;
      if (act === "skip") done({});
      if (act === "next") {
        const p: Record<string, string> = {};
        const a = v.querySelector<HTMLElement>('[data-age][aria-pressed="true"]')?.dataset.age;
        const r = v.querySelector<HTMLInputElement>("#z2d-role")?.value.trim().slice(0, 40);
        if (a) p.age = a;
        if (r) p.role = r;
        done(p);
      }
    });
  });
}
