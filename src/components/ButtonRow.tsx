import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

interface Item {
  key: string;
  label: string;
  content: ReactNode;
  season?: string;
  className?: string;
  pick: () => void;
  /** Called when someone rests on a choice they may be about to pick. */
  soon?: () => void;
}

/** Long enough to skip the choices a mouse or a swipe only passes over, in milliseconds. */
const REST = 60;

/** A row of choices that takes one Tab stop. Arrow keys move along it, and Enter or Space picks. */
export function ButtonRow({ label, className, items, selected }: { label: string; className: string; items: Item[]; selected: number }) {
  const row = useRef<HTMLDivElement>(null);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [at, setAt] = useState<number>();
  const [more, setMore] = useState(false);
  const stop = Math.min(at ?? Math.max(selected, 0), items.length - 1);

  useEffect(() => {
    row.current?.children[selected]?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [items[selected]?.key]);

  useEffect(() => {
    const el = row.current!;
    const measure = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => { watch.disconnect(); el.removeEventListener('scroll', measure); };
  }, [items.length]);

  const leave = () => clearTimeout(resting.current);
  const rest = (item: Item) => { leave(); resting.current = setTimeout(() => item.soon?.(), REST); };
  useEffect(() => leave, []);

  const move = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const next = { ArrowRight: stop + 1, ArrowLeft: stop - 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    (row.current!.children[Math.max(0, Math.min(items.length - 1, next))] as HTMLElement).focus();
  };

  return (
    <div className={className} role="toolbar" aria-label={label} ref={row} data-more={more || undefined} onKeyDown={move}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAt(undefined); }}>
      {items.map((item, i) => (
        <button key={item.key} type="button" tabIndex={i === stop ? 0 : -1} aria-pressed={i === selected} aria-label={item.label} data-season={item.season} className={item.className}
          onFocus={() => { setAt(i); rest(item); }} onBlur={leave} onPointerEnter={() => rest(item)} onPointerLeave={leave} onClick={item.pick}>
          {item.content}
        </button>
      ))}
    </div>
  );
}
