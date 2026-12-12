// Analytics & monitoring logos (Simple Icons, CC0). Shown in grey, brand colour on hover.
import { siDatadog, siGoogleanalytics, siHotjar, siMixpanel, siPosthog, siSentry } from "simple-icons";

const ICONS = [siHotjar, siSentry, siPosthog, siMixpanel, siGoogleanalytics, siDatadog];

export function mountLogos(): void {
  const ul = document.querySelector<HTMLElement>("[data-logos]");
  if (!ul) return;
  ul.innerHTML = ICONS.map(
    (i) =>
      `<li style="--brand:#${i.hex}" title="${i.title}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i.path}"/></svg><span>${i.title}</span></li>`,
  ).join("");
}
