/** Keep status distinct from the numbered mission marker. No emoji fonts. */
/** passed は試験の合格（Q14）。旧クリアは「クリア」「確認済み」のままで、「合格」とは出さない。 */
export function MissionStatusBadge({ complete, unlocked, chapter = false, passed = false }: { complete: boolean; unlocked: boolean; chapter?: boolean; passed?: boolean }) {
  const status = passed ? 'passed' : complete ? 'complete' : unlocked ? 'open' : 'locked';
  return <span class="friend-status-badge" data-status={status}>
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {complete || passed ? <path d="m5 12 4 4L19 6"/> : <><rect x="5" y="10" width="14" height="11" rx="2"/>
        {unlocked ? <path d="M8 10V6a4 4 0 0 1 7.5-2M12 14v3"/> : <path d="M8 10V6a4 4 0 1 1 8 0v4M12 14v3"/>}</>}
    </svg>
    {passed ? '合格' : complete ? chapter ? 'クリア' : '確認済み' : unlocked ? '挑戦可' : '未解放'}
  </span>;
}
