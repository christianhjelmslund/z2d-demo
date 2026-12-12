// z2d widget entry.
// Loaded via: <script src=".../z2d.js" data-project="..." async></script>
//
// v0: mounts a single dot in the bottom-right corner, inside a shadow root so
// host-page CSS cannot touch it and ours cannot leak out.

const HOST_ID = "z2d-root";

const STYLES = `
  :host { all: initial; }
  .dot {
    position: fixed;
    right: 24px;
    bottom: 24px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #7c5cff;
    box-shadow: 0 0 0 0 rgba(124, 92, 255, 0.6);
    animation: pulse 2s infinite;
    z-index: 2147483647;
    cursor: pointer;
  }
  @keyframes pulse {
    0%   { box-shadow: 0 0 0 0 rgba(124, 92, 255, 0.6); }
    70%  { box-shadow: 0 0 0 14px rgba(124, 92, 255, 0); }
    100% { box-shadow: 0 0 0 0 rgba(124, 92, 255, 0); }
  }
`;

function mount(): void {
  if (document.getElementById(HOST_ID)) return; // loaded twice: keep the first

  const host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>${STYLES}</style><div class="dot" part="dot" aria-hidden="true"></div>`;
  document.body.appendChild(host);
}

export function init(): void {
  try {
    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount, { once: true });
  } catch (err) {
    // Never break the host page.
    console.warn("[z2d] failed to mount", err);
  }
}

init();
