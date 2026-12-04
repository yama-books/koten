import type { ComponentChildren } from 'preact';

export function Disclosure({ children }: { children: ComponentChildren }) {
  return <div class="karuta-disclosure"><div class="karuta-disclosure-content">{children}</div></div>;
}
