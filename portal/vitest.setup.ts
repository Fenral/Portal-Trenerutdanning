import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, vi } from "vitest";

import "@testing-library/jest-dom/vitest";

/**
 * next/font/google kjører gjennom Next sin byggpipeline og finnes ikke som en
 * vanlig funksjon under vitest. Rot-layouten laster Manrope — hele portalens
 * eneste font — og ville ellers kastet ved import. Mocken gir samme form som
 * Next returnerer.
 */
const mockFont = () => ({
  className: "mock-font",
  variable: "mock-font-variable",
  style: { fontFamily: "mock" },
});

vi.mock("next/font/google", () => ({
  Manrope: mockFont,
}));

/**
 * Riv ned det testen tegnet, og tøm Reacts kø mens jsdom ennå finnes.
 * next/link starter en tidtaker etter tegning, og oppdateringen derfra kunne
 * ellers kjøre etter at vinduet er borte: «window is not defined», tilfeldig.
 */
afterEach(cleanup);
afterAll(async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
});
