import { useRef } from "react";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from "react-native";

import { Spacing } from "@/constants/theme";
import { disclosureScrollTarget } from "@/utils/disclosure-scroll";
import { useReducedMotion } from "./use-reduced-motion";

// The section may be nested in a card or a virtualized list cell. Measure both
// in the same coordinate space after expansion, including any sibling collapse.
export function useDisclosureScroll(scrollTo: (y: number, animated: boolean) => void, topInset = 0) {
  const reducedMotion = useReducedMotion();
  const viewport = useRef<LayoutChangeEvent["currentTarget"] | null>(null);
  const offset = useRef(0);
  const pending = useRef<{ id: string; origin: number } | null>(null);
  const restore = useRef<{ id: string; origin: number } | null>(null);

  function cancel() {
    pending.current = null;
    restore.current = null;
  }

  function toggle(id: string, expanded: boolean) {
    const previous = restore.current;
    cancel();
    if (!expanded) pending.current = { id, origin: Math.max(0, offset.current) };
    else if (previous?.id === id) scrollTo(previous.origin, !reducedMotion);
  }

  function layout(id: string, event: LayoutChangeEvent) {
    const request = pending.current;
    const container = viewport.current;
    if (!container || request?.id !== id) return;
    const section = event.currentTarget;
    container.measureInWindow((_, top, _width, height) => {
      section.measureInWindow((_, y, _width, size) => {
        if (pending.current !== request || viewport.current !== container) return;
        pending.current = null;
        const start = offset.current + y - top - topInset;
        const target = disclosureScrollTarget(offset.current, height - topInset, start, start + size, Spacing.sm);
        if (target === null) return;
        restore.current = request;
        scrollTo(target, !reducedMotion);
      });
    });
  }

  function onOffset(y: number) {
    offset.current = y;
  }

  return {
    toggle, layout, cancel, onOffset,
    onLayout(event: LayoutChangeEvent) { viewport.current = event.currentTarget; },
    onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) { onOffset(event.nativeEvent.contentOffset.y); },
  };
}
