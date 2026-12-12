// Generates tokens.css from tokens.ts. Run: pnpm --filter @z2d/design-system build
// `--check` exits non-zero if tokens.css is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { coreVars, dark, light, roleVars, toCss, widgetVars, duration } from "../tokens.ts";

const out = fileURLToPath(new URL("../tokens.css", import.meta.url));

const reducedMotion = Object.keys(duration)
  .map((k) => `    --z2d-duration-${k}: 0ms;`)
  .join("\n");

const css = `/* Bolo design tokens. GENERATED from tokens.ts: do not edit by hand. */

/* Core scales + light semantic roles + widget layer */
${toCss(":root", { ...coreVars(light), ...widgetVars() })}
/* Dark: opt in with data-theme="dark" on any element */
${toCss('[data-theme="dark"]', roleVars(dark))}
@media (prefers-reduced-motion: reduce) {
  :root {
${reducedMotion}
    --z2d-w-duration-pop: 0ms;
  }
}
`;

if (process.argv.includes("--check")) {
  const current = readFileSync(out, "utf8");
  if (current !== css) {
    console.error("tokens.css is out of date: run `pnpm --filter @z2d/design-system build`");
    process.exit(1);
  }
  console.log("tokens.css is up to date");
} else {
  writeFileSync(out, css);
  console.log("wrote tokens.css");
}
