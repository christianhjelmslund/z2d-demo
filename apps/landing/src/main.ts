import "./styles.css";
import { mountTry } from "./picker";
import { mountLogos } from "./logos";

// nav hairline once scrolled
const nav = document.querySelector<HTMLElement>("[data-nav]");
const onScroll = () => nav?.classList.toggle("is-scrolled", window.scrollY > 8);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

// fade content in as it scrolls into view
const reveals = document.querySelectorAll<HTMLElement>(".reveal");
document.querySelectorAll<HTMLElement>(".hero__copy > .reveal").forEach((el, i) => el.style.setProperty("--delay", `${i * 80}ms`));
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
document.documentElement.classList.add("js-reveal");

mountTry();
mountLogos();
