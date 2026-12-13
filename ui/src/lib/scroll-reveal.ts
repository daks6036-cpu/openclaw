/**
 * Scroll reveal fallback for browsers without CSS scroll-driven animations
 * (`animation-timeline: view()`). On capable browsers this does nothing.
 * Adds `.oc-rv` to matching elements and flips `.oc-rv-in` when they enter
 * the viewport. New nodes are picked up via a MutationObserver so the
 * observer cost stays a single subtree watch for the document lifetime.
 */

const REVEAL_SELECTORS = [
  ".chat-bubble",
  '[class*="session-row"]',
  '[class*="cron-row"]',
  '[class*="approval-row"]',
  '[class*="settings-section"]',
  '[class*="plugin-row"]',
].join(",");

export function initScrollReveal(): void {
  if (typeof document === "undefined") return;
  if (typeof window !== "undefined" && window.CSS?.supports?.("animation-timeline", "view()")) return;
  if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (typeof IntersectionObserver === "undefined") return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("oc-rv-in");
          observer.unobserve(entry.target);
        }
      }
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0.05 },
  );

  const scan = (root: ParentNode): void => {
    if (!("querySelectorAll" in root)) return;
    for (const el of root.querySelectorAll(REVEAL_SELECTORS)) {
      if (el.classList.contains("oc-rv")) continue;
      el.classList.add("oc-rv");
      observer.observe(el);
    }
  };

  scan(document);
  if (document.body) {
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1) continue;
          const el = node as Element;
          if (el.matches?.(REVEAL_SELECTORS)) {
            if (!el.classList.contains("oc-rv")) {
              el.classList.add("oc-rv");
              observer.observe(el);
            }
          }
          scan(el);
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }
}
