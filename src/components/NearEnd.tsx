import { useEffect, useEffectEvent, useRef } from 'react';

/** Marks the end of a partly shown list, and asks for more just before it scrolls into view. Give it a new key after each batch, so it checks again. */
export function NearEnd({ more }: { more: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const reached = useEffectEvent(more);
  useEffect(() => {
    // The huge top margin counts jumping straight past the end, to the footer, as reaching it.
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) reached(); }, { rootMargin: '100000px 0px 400px' });
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, []);
  return <div ref={end} />;
}
