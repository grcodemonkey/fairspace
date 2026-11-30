import { vi } from "vitest";

// connection() throws outside a request; requireUser() calls it to defer Auth.js's random draws past the prerender.
vi.mock("next/server", async (importActual) => ({ ...(await importActual<typeof import("next/server")>()), connection: async () => {} }));
