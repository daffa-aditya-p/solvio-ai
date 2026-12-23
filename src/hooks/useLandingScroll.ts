import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

const trackedSections = ['home', 'products', 'gallery', 'about', 'care', 'contact'] as const;
const NAV_COLLAPSE_RANGE = 220;
type Section = typeof trackedSections[number];
type NavSection = Exclude<Section, 'care'>;

export function useLandingScroll(root: RefObject<HTMLElement | null>) {
  const [scrolled, setScrolled] = useState(false);
  const [section, setSection] = useState<Section>('home');
  const [destination, setDestination] = useState<NavSection | null>(null);
  const pending = useRef<NavSection | null>(null);
  const timeout = useRef<number | undefined>(undefined);

  const clearDestination = useCallback(() => {
    if (pending.current === null) return;
    pending.current = null;
    window.clearTimeout(timeout.current);
    setDestination(null);
  }, []);

  function selectSection(next: NavSection) {
    pending.current = next;
    window.clearTimeout(timeout.current);
    setDestination(next);
    // Fall back to the real scroll position if no anchor scroll completes.
    timeout.current = window.setTimeout(clearDestination, 1200);
  }

  useEffect(() => {
    const container = root.current;
    const header = container?.querySelector<HTMLElement>('.wc-header');
    if (!container || !header) return;
    const headerSlot = header;

    const sections = trackedSections.map((id) => container.querySelector<HTMLElement>(`#${id}`));
    const footer = container.querySelector<HTMLElement>('#contact');
    let observer: IntersectionObserver | undefined;
    let footerObserver: IntersectionObserver | undefined;
    let readingBandBottom = 0;
    let footerActivationLine = 0;
    let frame: number | null = null;
    let previousProgress = -1;

    function updateSection() {
      frame = null;
      const y = window.scrollY;
      // Switch to dark labels once the scroll-linked ivory surface is light enough.
      setScrolled((compact) => y > (compact ? 100 : 108));
      let current: Section = 'home';
      sections.forEach((target, index) => {
        if (target && target.getBoundingClientRect().top <= readingBandBottom + 1) current = trackedSections[index];
      });
      // Activate Contact as the footer enters view, not only at maximum scroll.
      if (footer && footer.getBoundingClientRect().top <= footerActivationLine + 1) current = 'contact';
      setSection(current);
      if (current === pending.current) clearDestination();

      const progress = Math.min(1, Math.max(0, y / NAV_COLLAPSE_RANGE));
      if (progress !== previousProgress) {
        previousProgress = progress;
        headerSlot.style.setProperty('--wc-nav-progress', String(progress));
      }
    }

    function scheduleUpdate() {
      // Sample the actual position in both directions, even when a fast scroll
      // skips the observer's narrow band or reverses on a fractional boundary.
      if (frame === null) frame = window.requestAnimationFrame(updateSection);
    }

    function observeSections() {
      observer?.disconnect();
      footerObserver?.disconnect();
      const readingLine = Math.min(headerSlot.offsetHeight + 12, window.innerHeight - 2);
      // An entry can fire as soon as it touches the bottom of the observer band.
      readingBandBottom = readingLine + 2;
      const footerInset = Math.min(96, Math.floor(window.innerHeight * 0.2));
      footerActivationLine = window.innerHeight - footerInset;
      if ('IntersectionObserver' in window) {
        const bottom = window.innerHeight - readingBandBottom;
        observer = new IntersectionObserver(scheduleUpdate, {
          rootMargin: `-${readingLine}px 0px -${bottom}px 0px`,
        });
        sections.forEach((target) => { if (target) observer?.observe(target); });
        if (footer) {
          footerObserver = new IntersectionObserver(scheduleUpdate, {
            rootMargin: `0px 0px -${footerInset}px 0px`,
          });
          footerObserver.observe(footer);
        }
      }
      scheduleUpdate();
    }

    observeSections();
    function onScrollKey(event: KeyboardEvent) {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
        clearDestination();
      }
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', observeSections);
    window.addEventListener('wheel', clearDestination, { passive: true });
    window.addEventListener('touchstart', clearDestination, { passive: true });
    window.addEventListener('keydown', onScrollKey);
    return () => {
      observer?.disconnect();
      footerObserver?.disconnect();
      if (frame !== null) window.cancelAnimationFrame(frame);
      headerSlot.style.removeProperty('--wc-nav-progress');
      window.clearTimeout(timeout.current);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', observeSections);
      window.removeEventListener('wheel', clearDestination);
      window.removeEventListener('touchstart', clearDestination);
      window.removeEventListener('keydown', onScrollKey);
    };
  }, [root, clearDestination]);

  const activeSection: NavSection = section === 'care' ? 'about' : section;
  return { scrolled, activeSection, highlightedSection: destination ?? activeSection, selectSection, surface: section === 'care' || section === 'contact' ? 'sand' : 'cream' };
}
