export function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return <header class="page__head">
    <button type="button" class="icon-button" aria-label="ホームへ戻る" onClick={onBack}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
    <h1>{title}</h1>
  </header>;
}
