"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { backgrounds, backgroundSizes, defaultSlideBackgrounds } from "@/lib/models/appearance";
import { pages, type WorkspacePage } from "@/lib/models/workspace";
import { useAppearanceViewModel } from "@/lib/viewmodels/use-appearance-view-model";
import PageBackgroundSettings from "@/app/views/page-background-settings";

type Direction = "forward" | "backward";
const NavigationContext = createContext<((href: string, direction?: Direction) => void) | null>(null);
const AppearanceContext = createContext<ReturnType<typeof useAppearanceViewModel> | null>(null);
const INTERACTIVE = "a, button, input, select, textarea, label, details, [role='dialog'], [contenteditable='true'], [data-no-page-swipe]";

export function PageSlideLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const navigate = useContext(NavigationContext);
  return <Link href={href} {...props} onClick={(event) => {
    onClick?.(event);
    if (!navigate || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target === "_blank") return;
    event.preventDefault();
    navigate(href);
  }} />;
}

export function PageAppearanceSettings() {
  const controls = useContext(AppearanceContext);
  const [page, setPage] = useState<WorkspacePage>("dashboard");
  if (!controls) return null;
  return <section className="editorial-section appearance-settings" data-no-page-swipe>
    <div className="section-heading"><div><span className="section-index">APPEARANCE</span><h2>Page backgrounds</h2></div></div>
    <label className="background-page-picker">Choose a page<select value={page} onChange={(event) => setPage(event.target.value as WorkspacePage)}>{pages.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
    <PageBackgroundSettings page={page} controls={controls} />
  </section>;
}

export default function PageSlider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const index = pages.findIndex((item) => item.href === pathname);
  const [busy, setBusy] = useState(false);
  const [fallbackExit, setFallbackExit] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [direction, setDirection] = useState<Direction>("forward");
  const previousPath = useRef(pathname);
  const releaseTransition = useRef<(() => void) | null>(null);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackEntryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationLock = useRef(false);
  const nativeTransition = useRef(false);
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
  const wheelGesture = useRef<{ total: number; lastAt: number; blockedUntil: number; consumed: boolean; axis: "horizontal" | "vertical" | null }>({ total: 0, lastAt: 0, blockedUntil: 0, consumed: false, axis: null });
  const queuedMove = useRef<number | null>(null);
  const controls = useAppearanceViewModel();
  const activePage = index >= 0 ? pages[index].id : "dashboard";
  const backgroundId = controls.appearance.slideBackgrounds[activePage] ?? defaultSlideBackgrounds[activePage];
  const image = backgroundId === "custom" && controls.appearance.customImage
    ? `url("${controls.appearance.customImage}")` : (backgrounds.find((item) => item.id === backgroundId) ?? backgrounds[0]).image;

  function warmBackground(pageIndex: number): Promise<void> {
    if (pageIndex < 0) return Promise.resolve();
    const page = pages[pageIndex].id;
    const id = controls.appearance.slideBackgrounds[page] ?? defaultSlideBackgrounds[page];
    const source = id === "custom" ? controls.appearance.customImage : backgrounds.find((item) => item.id === id)?.image.match(/^url\(['"]?(.+?)['"]?\)$/)?.[1];
    if (!source) return Promise.resolve();
    const picture = new Image();
    picture.src = source;
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, 500);
      void picture.decode().catch(() => {}).finally(() => { clearTimeout(timer); resolve(); });
    });
  }

  useLayoutEffect(() => {
    if (previousPath.current !== pathname) {
      const previousIndex = pages.findIndex((item) => item.href === previousPath.current);
      if (!navigationLock.current) setDirection(index < previousIndex ? "backward" : "forward");
      previousPath.current = pathname;
      setFallbackExit(false);
      if (!nativeTransition.current) {
        if (fallbackMode) {
          if (fallbackEntryTimer.current) clearTimeout(fallbackEntryTimer.current);
          fallbackEntryTimer.current = setTimeout(finishNavigation, 320);
        } else finishNavigation();
      }
      releaseTransition.current?.();
      releaseTransition.current = null;
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
    }
  }, [pathname, index, fallbackMode]);

  function finishNavigation() {
    if (fallbackEntryTimer.current) clearTimeout(fallbackEntryTimer.current);
    fallbackEntryTimer.current = null;
    nativeTransition.current = false;
    navigationLock.current = false;
    wheelGesture.current.blockedUntil = performance.now() + 200;
    document.documentElement.style.removeProperty("--carousel-release-x");
    const surface = document.querySelector<HTMLDivElement>(".page-surface[data-dragging]");
    if (surface) resetDrag(surface);
    setBusy(false);
  }

  const navigate = useCallback((href: string, requestedDirection?: Direction) => {
    const targetPath = new URL(href, window.location.origin).pathname;
    if (targetPath === pathname || navigationLock.current) return;
    const targetIndex = pages.findIndex((item) => item.href === targetPath);
    const nextDirection = requestedDirection ?? (targetIndex < index ? "backward" : "forward");
    navigationLock.current = true;
    setBusy(true);
    setDirection(nextDirection);
    document.documentElement.dataset.pageSlideDirection = nextDirection;
    const surface = document.querySelector<HTMLDivElement>(".page-surface");
    const drag = Number.parseFloat(surface?.style.getPropertyValue("--page-drag") || "0") || 0;
    const releaseX = nextDirection === "forward" ? Math.min(0, drag) : Math.max(0, drag);
    document.documentElement.style.setProperty("--carousel-release-x", `${releaseX}px`);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFallbackMode(!document.startViewTransition && !reduced);
    if (document.startViewTransition && !reduced) {
      nativeTransition.current = true;
      const pictureReady = warmBackground(targetIndex);
      const transition = document.startViewTransition(async () => {
        await Promise.all([pictureReady, new Promise<void>((resolve) => {
          releaseTransition.current = resolve;
          transitionTimer.current = setTimeout(() => {
            resolve();
            releaseTransition.current = null;
          }, 5000);
          router.push(href);
        })]);
      });
      void transition.finished.catch(() => {}).finally(finishNavigation);
    } else {
      setFallbackExit(!reduced);
      transitionTimer.current = setTimeout(() => router.push(href), reduced ? 0 : 100);
    }
  }, [pathname, index, router, controls.appearance.slideBackgrounds, controls.appearance.customImage]);

  function move(offset: number) {
    if (index < 0) return;
    if (navigationLock.current) {
      // Keep one deliberate next gesture instead of dropping it during a transition.
      queuedMove.current = offset;
      return;
    }
    navigate(pages[(index + offset + pages.length) % pages.length].href, offset > 0 ? "forward" : "backward");
  }

  useEffect(() => {
    if (busy || navigationLock.current || index < 0 || queuedMove.current === null) return;
    const offset = queuedMove.current;
    queuedMove.current = null;
    const frame = requestAnimationFrame(() => move(offset));
    return () => cancelAnimationFrame(frame);
  }, [busy, index, navigate]);

  function handleKey(event: globalThis.KeyboardEvent) {
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    if (!(event.target instanceof HTMLElement)) return;
    if (event.target !== document.body && event.target !== document.documentElement && !event.target.closest(".page-slider")) return;
    if ((event.target as HTMLElement).closest("input, select, textarea, [contenteditable='true'], details, [data-no-page-swipe]")) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      if (!event.repeat) move(event.key === "ArrowRight" ? 1 : -1);
    }
  }

  function handleWheel(event: WheelEvent) {
    if (index < 0 || event.ctrlKey || event.metaKey || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    if (!(event.target instanceof HTMLElement)) return;
    const target = event.target;
    if (target !== document.body && target !== document.documentElement && !target.closest(".page-surface")) return;
    if (target.closest("input, select, textarea, details, [contenteditable='true'], [data-no-page-swipe]")) return;
    for (let element: HTMLElement | null = target; element && !element.classList.contains("page-surface"); element = element.parentElement) {
      if (element.scrollWidth > element.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(element).overflowX)) return;
    }
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerWidth : 1;
    const dx = (event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX) * scale;
    const dy = event.shiftKey && event.deltaX === 0 ? 0 : event.deltaY * scale;
    const now = performance.now();
    const current = wheelGesture.current;
    if (now - current.lastAt > 200 && now >= current.blockedUntil && !navigationLock.current) {
      current.total = 0;
      current.consumed = false;
      current.axis = null;
    }
    current.lastAt = now;
    if (!current.axis && Math.abs(dx) + Math.abs(dy) > 3) {
      if (Math.abs(dx) > Math.abs(dy) * 1.2) current.axis = "horizontal";
      else if (Math.abs(dy) > Math.abs(dx) * 1.2) current.axis = "vertical";
    }
    if (current.axis !== "horizontal" || Math.abs(dx) < .5) return;
    // Lock direction for the whole gesture so vertical scrolling and momentum stay predictable.
    if (event.cancelable) event.preventDefault();
    if (current.consumed) return;
    if (Math.sign(dx) !== Math.sign(current.total)) current.total = 0;
    current.total += dx;
    if (Math.abs(current.total) >= 60) {
      current.consumed = true;
      move(current.total > 0 ? 1 : -1);
    }
  }

  useEffect(() => {
    document.addEventListener("keydown", handleKey);
    document.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("wheel", handleWheel);
    };
  }, [index, navigate]);

  useEffect(() => {
    if (index < 0) return;
    router.prefetch(pages[(index + 1) % pages.length].href);
    router.prefetch(pages[(index - 1 + pages.length) % pages.length].href);
    void warmBackground((index + 1) % pages.length);
    void warmBackground((index - 1 + pages.length) % pages.length);
  }, [index, router, controls.appearance.slideBackgrounds, controls.appearance.customImage]);

  useEffect(() => () => {
    releaseTransition.current?.();
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    if (fallbackEntryTimer.current) clearTimeout(fallbackEntryTimer.current);
    document.documentElement.style.removeProperty("--carousel-release-x");
  }, []);

  function startGesture(event: PointerEvent<HTMLDivElement>) {
    gesture.current = null;
    if (!event.isPrimary || event.button !== 0 || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    const target = event.target as HTMLElement;
    if (target.closest(INTERACTIVE)) return;
    // Let tables, navigation strips, and other horizontal scrollers retain their own gestures.
    for (let element: HTMLElement | null = target; element && element !== event.currentTarget; element = element.parentElement) {
      if (element.scrollWidth > element.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(element).overflowX)) return;
    }
    gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function endGesture(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      window.getSelection()?.removeAllRanges();
      if (navigationLock.current) resetDrag(event.currentTarget);
      move(dx < 0 ? 1 : -1);
    } else resetDrag(event.currentTarget);
  }

  function resetDrag(element: HTMLDivElement) {
    delete element.dataset.dragging;
    element.style.removeProperty("--page-drag");
  }

  function updateGesture(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      event.currentTarget.dataset.dragging = "true";
      const limit = window.innerWidth * .85;
      event.currentTarget.style.setProperty("--page-drag", `${Math.max(-limit, Math.min(limit, dx))}px`);
      window.getSelection()?.removeAllRanges();
    }
  }

  function cancelGesture(event: PointerEvent<HTMLDivElement>) {
    if (!gesture.current) return;
    gesture.current = null;
    resetDrag(event.currentTarget);
  }

  if (index < 0) return <NavigationContext.Provider value={navigate}>{children}</NavigationContext.Provider>;
  return <NavigationContext.Provider value={navigate}><AppearanceContext.Provider value={controls}>
    <div className="page-slider" role="region" aria-roledescription="carousel" aria-label="VulnoScope sections" aria-describedby="page-carousel-instructions" aria-busy={busy} style={{ "--page-background": image, "--page-background-size": backgroundSizes[backgroundId] ?? "cover", "--page-shade": controls.appearance.dimming / 100, "--page-backdrop-visible": controls.appearance.photoBackdrop ? 1 : 0, "--page-position": controls.appearance.position } as CSSProperties}>
      <p id="page-carousel-instructions" className="visually-hidden">Turn pages with a horizontal trackpad or touch swipe, mouse dragging, or the left and right arrow keys. Arrow keys retain their usual behavior inside form fields. The last page wraps around to the first.</p>
      <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{pages[index].label}, section {index + 1} of {pages.length}</p>
      <div className="site-backdrop" aria-hidden="true" />
      <div key={pathname} className={`page-surface direction-${direction}${fallbackExit ? " page-leaving" : fallbackMode ? " page-entering" : ""}`}
        role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${pages.length}: ${pages[index].label}`}
        onPointerDown={startGesture} onPointerMove={updateGesture} onPointerUp={endGesture} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}>
        {children}
      </div>
    </div>
  </AppearanceContext.Provider></NavigationContext.Provider>;
}
