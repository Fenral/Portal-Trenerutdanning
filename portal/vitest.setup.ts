import { vi } from "vitest";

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
