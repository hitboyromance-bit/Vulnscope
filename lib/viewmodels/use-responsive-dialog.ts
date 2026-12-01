"use client";
import { useEffect, useRef, useState, type RefObject } from "react";

/** On narrow screens the detail sidebar becomes a modal, including keyboard behavior. */
export function useResponsiveDialog(panel: RefObject<HTMLElement | null>, onClose: () => void) {
  const [modal, setModal] = useState(false);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1100px)");
    const update = () => setModal(media.matches); update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!modal || !panel.current) return;
    const element = panel.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const siblings = new Map<HTMLElement, boolean>();
    for (let ancestor: HTMLElement | null = element; ancestor?.parentElement; ancestor = ancestor.parentElement) {
      for (const sibling of ancestor.parentElement.children) {
        if (sibling !== ancestor && sibling instanceof HTMLElement) { siblings.set(sibling, sibling.inert); sibling.inert = true; }
      }
    }
    if (!element.contains(document.activeElement)) element.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close.current(); }
      if (event.key !== "Tab") return;
      const candidates = [...element.querySelectorAll<HTMLElement>("a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter((node) => !node.matches(":disabled") && node.getClientRects().length);
      const first = candidates[0]; const last = candidates.at(-1);
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !candidates.includes(document.activeElement as HTMLElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !element.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keydown, true);
    return () => {
      document.removeEventListener("keydown", keydown, true);
      siblings.forEach((inert, sibling) => { sibling.inert = inert; });
      document.body.style.overflow = overflow;
      if (previous?.isConnected && !element.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [modal, panel]);
  return modal;
}
