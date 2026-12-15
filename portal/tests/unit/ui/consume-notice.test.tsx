import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConsumeNotice } from "@/components/ui/ConsumeNotice";

/**
 * ADM-08: bekreftelsen skal ikke overleve en refresh. Testen beviser at
 * parameteren faktisk fjernes fra adressen, ikke bare at komponenten
 * rendrer uten å kaste.
 */
describe("ConsumeNotice", () => {
  it("fjerner notis-parameteren fra adressen", () => {
    window.history.replaceState({}, "", "/admin/courses/abc?notice=lagret");
    const replaceState = vi.spyOn(window.history, "replaceState");

    render(<ConsumeNotice />);

    expect(replaceState).toHaveBeenCalledWith({}, "", "/admin/courses/abc");
    replaceState.mockRestore();
  });

  it("beholder andre parametre", () => {
    window.history.replaceState(
      {},
      "",
      "/admin/courses/abc?notice=lagret&fane=oppmote",
    );
    const replaceState = vi.spyOn(window.history, "replaceState");

    render(<ConsumeNotice />);

    expect(replaceState).toHaveBeenCalledWith(
      {},
      "",
      "/admin/courses/abc?fane=oppmote",
    );
    replaceState.mockRestore();
  });

  it("rører ikke adressen når notisen ikke er der", () => {
    window.history.replaceState({}, "", "/admin/courses/abc");
    const replaceState = vi.spyOn(window.history, "replaceState");

    render(<ConsumeNotice />);

    expect(replaceState).not.toHaveBeenCalled();
    replaceState.mockRestore();
  });
});
