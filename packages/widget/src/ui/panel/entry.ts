/// <reference types="vite/client" />
// Entry of the lazy session chunk (dist/z2d-session.js). Loaded after the
// person clicks Start; registers itself on window for the loader to pick up.
//
// Engine: the real one from src/session/index.ts when it exists, else the
// scripted fake (src/dev). data-engine="fake" or ?z2d-engine=fake forces the fake.

import type { CreateSession } from "../../session/contract";
import { createFakeSession, DEMO_TASKS } from "../../dev/fake-session";
import type { SessionChunk } from "../types";
import { mountPanel } from "./panel";
import { mountProfile } from "./profile";

// Glob, so this builds whether or not the engine exists yet.
const engines = import.meta.glob<{ createSession?: CreateSession }>("../../session/index.ts", { eager: true });
const realEngine = Object.values(engines)[0]?.createSession;

const chunk: SessionChunk = {
  mountProfile,
  mountSession(host) {
    const create = host.config.engine !== "fake" && realEngine ? realEngine : createFakeSession;
    // Tasks will come from the study config (API); demo tasks until then.
    return mountPanel(host, create, DEMO_TASKS);
  },
};

window.__z2d_session = chunk;
