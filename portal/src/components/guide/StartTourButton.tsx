"use client";

import { GUIDE_START_EVENT } from "@/features/guide/steps";

/** Starter velkomstrundturen i skallet, samme som «Rundtur» øverst. */
export function StartTourButton() {
  return (
    <button
      className="ds-button"
      data-variant="secondary"
      onClick={() => {
        window.scrollTo({ top: 0 });
        window.dispatchEvent(new Event(GUIDE_START_EVENT));
      }}
      type="button"
    >
      Start rundturen
    </button>
  );
}
