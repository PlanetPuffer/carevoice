import { useId } from "react";
import { FULL_APP_ONLY } from "@/lib/runtime";

/**
 * For controls this build cannot offer. They stay focusable but inert, and point at a visually hidden explanation,
 * so the reason reaches keyboard, touch and screen reader users as well as the hover tooltip.
 */
export function useFullAppOnly() {
  const id = useId();
  return {
    props: {
      "aria-disabled": true,
      "aria-describedby": id,
      title: FULL_APP_ONLY,
      className: "cursor-not-allowed opacity-60",
    } as const,
    explanation: (
      <span id={id} className="sr-only">
        {FULL_APP_ONLY}
      </span>
    ),
  };
}
