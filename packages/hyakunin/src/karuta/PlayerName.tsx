import { NameText } from './Phrases.tsx';
import { useEffect, useRef, useState } from 'preact/hooks';
import { playerName, playerReading } from './player-name.ts';

/** An assigned name. When its reading is recorded, a tap shows it in a small balloon that moves nothing around it. */
export function PlayerName({ code }: { code: string }) {
  const reading = playerReading(code);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
  }, [open]);
  if (!reading) return <b><NameText>{playerName(code)}</NameText></b>;
  return <span class="karuta-assigned-name" ref={root}>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><b><NameText>{playerName(code)}</NameText></b></button>
    <span class="karuta-assigned-name__reading" role="status">{open && <span>{reading}</span>}</span>
  </span>;
}
