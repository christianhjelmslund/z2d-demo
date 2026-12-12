import "./styles.css";
import { onAccent } from "@z2d/design-system";
import { mountPicker } from "./picker";

document.documentElement.classList.remove("no-js");

// ---------------------------------------------------------------- nav hairline on scroll
const nav = document.querySelector<HTMLElement>("[data-nav]");
const onScroll = () => nav?.classList.toggle("is-scrolled", window.scrollY > 8);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// ---------------------------------------------------------------- reveal on scroll
const reveals = document.querySelectorAll<HTMLElement>(".reveal, .gap");
// stagger siblings that reveal together
document.querySelectorAll<HTMLElement>(".steps, .features, .hero__copy").forEach((group) => {
  Array.from(group.querySelectorAll<HTMLElement>(":scope > .reveal, :scope > li")).forEach((el, i) =>
    el.style.setProperty("--delay", `${i * 80}ms`),
  );
});
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
  );
  reveals.forEach((el) => io.observe(el));
} else {
  reveals.forEach((el) => el.classList.add("is-in"));
}

// ---------------------------------------------------------------- copy snippet
const copyBtn = document.querySelector<HTMLButtonElement>("[data-copy]");
const code = document.querySelector<HTMLElement>("[data-code]");
copyBtn?.addEventListener("click", async () => {
  const label = copyBtn.querySelector("[data-copy-label]");
  try {
    await navigator.clipboard.writeText(code?.textContent ?? "");
    if (label) label.textContent = "Copied";
    copyBtn.classList.add("is-done");
  } catch {
    if (label) label.textContent = "Press ⌘C";
  }
  setTimeout(() => {
    if (label) label.textContent = "Copy";
    copyBtn.classList.remove("is-done");
  }, 1800);
});

// ---------------------------------------------------------------- dummy CTA
const form = document.querySelector<HTMLFormElement>("[data-cta]");
const done = document.querySelector<HTMLElement>("[data-cta-done]");
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = form.querySelector("input");
  if (!input?.checkValidity()) {
    form.classList.remove("is-invalid");
    void form.offsetWidth; // restart the animation
    form.classList.add("is-invalid");
    input?.focus();
    return;
  }
  form.hidden = true;
  if (done) done.hidden = false;
});

// ---------------------------------------------------------------- brand colour
// The page's own widget mockups re-theme via --z2d-accent; the live preview drives the real widget.
mountPicker({
  onChange(color) {
    const root = document.documentElement.style;
    root.setProperty("--z2d-accent", color);
    root.setProperty("--z2d-w-on-accent", onAccent(color));
  },
});
