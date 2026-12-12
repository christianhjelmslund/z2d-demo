// "How it works for you": a small configurator. Each choice updates what end users
// will be asked and the expected participation (only the voice effect is quantified:
// asking for the mic loses about a third of participants).

const Q_LABEL: Record<string, string> = { age: "age range", role: "role", usage: "how often they use it" };

export function mountSetup(): void {
  const form = document.querySelector<HTMLFormElement>("[data-setup]");
  const list = document.querySelector<HTMLElement>("[data-sum]");
  const meter = document.querySelector<HTMLElement>("[data-meter]");
  const meterLabel = document.querySelector<HTMLElement>("[data-meter-label]");
  if (!form || !list || !meter || !meterLabel) return;

  const render = () => {
    const data = new FormData(form);
    const voice = data.has("voice");
    const clicks = data.has("clicks");
    const qs = data.getAll("q").map(String);

    const items = ["Agree to a two-minute session"];
    items.push(voice ? "Talk out loud, after allowing the microphone" : "Type short answers");
    if (clicks) items.push("Let z2d see their clicks on this page");
    if (qs.length) items.push(`Tell you their ${qs.map((q) => Q_LABEL[q]).join(", ")}`);
    list.innerHTML = items.map((t) => `<li>${t}</li>`).join("");

    const pct = voice ? 67 : 100;
    meter.style.setProperty("--v", `${pct}%`);
    meterLabel.textContent = voice ? "About 2 in 3" : "Highest";
  };
  form.addEventListener("change", render);
  form.addEventListener("submit", (e) => e.preventDefault());
  render();
}
