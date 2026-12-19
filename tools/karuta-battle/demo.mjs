import { createTable } from './fake-transport.mjs';

const demo = document.querySelector('#demo');
const capacityInput = document.querySelector('#capacity');
const restart = document.querySelector('#restart');
const seats = document.querySelector('#seats');
const phase = document.querySelector('#phase');
const timer = document.querySelector('#timer');
const prompt = document.querySelector('#prompt');
const instruction = document.querySelector('#instruction');

const phaseLabels = {
  LOBBY: '準備',
  COUNTDOWN: '開始まで',
  ROUND_OPEN: '札を取る',
  ROUND_REVIEW: '札の確認',
  RESULTS: '対戦結果',
  CLOSED: '終了',
};

let table;
let snapshot;
let previousFrame;
let panels = [];
let unsubscriptions = [];

function updateText(element, value) {
  if (element.textContent !== value) {
    element.textContent = value;
  }
}

function makePanel(seat, connection) {
  const panel = document.createElement('section');
  panel.className = 'seat';
  panel.dataset.seat = seat;
  panel.setAttribute('aria-labelledby', `seat-${seat}-title`);
  panel.innerHTML = `
    <div class="seat-heading">
      <h2 id="seat-${seat}-title">席${seat}</h2>
      <p class="score"><strong>0</strong> 枚</p>
    </div>
    <div class="seat-actions">
      <p class="seat-status"></p>
      <button type="button" class="ready" aria-label="席${seat}の準備を完了する">準備完了</button>
    </div>
    <div class="cards" aria-label="席${seat}の取り札"></div>`;

  const ready = panel.querySelector('.ready');
  const cards = panel.querySelector('.cards');
  ready.addEventListener('click', () => {
    if (ready.getAttribute('aria-disabled') === 'false') {
      connection.ready();
    }
  });

  let renderedView;
  const slots = Array.from({ length: 5 }, () => {
    const button = document.createElement('button');
    button.className = 'card';
    button.type = 'button';
    const label = document.createElement('span');
    label.className = 'card-label';
    const state = document.createElement('span');
    state.className = 'card-state';
    button.append(label, state);
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'false') {
        const input = renderedView;
        syncClock();
        connection.tap(button.dataset.poemId, input);
      }
    });
    cards.append(button);
    return { button, label, state };
  });

  return {
    panel,
    ready,
    status: panel.querySelector('.seat-status'),
    score: panel.querySelector('.score strong'),
    slots,
    render(view) {
      renderedView = view;
      renderPanel(view, view.players.find(player => player.seat === seat), this);
    },
  };
}

function renderPanel(view, player, panel) {
  const { seat, ready, score, attempted } = player;
  updateText(panel.score, String(score));
  panel.ready.hidden = view.phase !== 'LOBBY';
  panel.ready.setAttribute('aria-disabled', String(view.phase !== 'LOBBY' || ready));
  updateText(panel.status, view.phase === 'LOBBY'
    ? (ready ? '準備済み' : '準備待ち')
    : (view.phase === 'ROUND_OPEN' && attempted ? 'この回は選択済み' : ''));
  for (const [index, card] of panel.slots.entries()) {
    const slot = view.slots[index];
    const owner = slot?.owner;
    const claimed = owner != null;
    const available = view.phase === 'ROUND_OPEN' && !attempted && slot && !claimed && !slot.missed;
    card.button.dataset.poemId = slot?.id ?? '';
    card.button.dataset.owner = owner ?? '';
    card.button.dataset.missed = String(Boolean(slot?.missed));
    card.button.dataset.empty = String(!slot);
    card.button.setAttribute('aria-disabled', String(!available));
    updateText(card.label, claimed || slot?.missed ? '' : (slot?.label ?? '—'));
    const state = claimed ? (owner === seat ? '獲得' : `席${owner}が獲得`) : (slot?.missed ? '未取得' : '');
    updateText(card.state, state);
  }
}

function resultTitle(players) {
  const highest = Math.max(...players.map(({ score }) => score));
  const leaders = players.filter(({ score }) => score === highest);
  return leaders.length === 1 ? `席${leaders[0].seat}の勝ち` : '引き分け';
}

function roundContent(view) {
  switch (view.phase) {
    case 'LOBBY':
      return ['全員の準備を待っています', '各席の「準備完了」を押すと、対戦が始まります。'];
    case 'COUNTDOWN':
      return ['まもなく開始', 'お題と同じ文字の札を取ります。'];
    case 'ROUND_OPEN':
      return [view.prompt, '自分の席で、お題と同じ文字の札を選んでください。'];
    case 'ROUND_REVIEW':
      return [view.prompt, '各席の札に、この回の結果を表示しています。'];
    case 'RESULTS':
      return [resultTitle(view.players), '各席が取った札の枚数を確認できます。'];
    case 'CLOSED':
      return ['対戦終了', 'もう一度遊ぶには「卓を作り直す」を押してください。'];
  }
}

function renderTimer() {
  const remaining = snapshot?.until == null ? '' : `${Math.max(0, Math.ceil((snapshot.until - table.now()) / 1000))} 秒`;
  updateText(timer, remaining);
}

function render(view) {
  snapshot = view;
  demo.dataset.phase = view.phase;
  updateText(phase, phaseLabels[view.phase]);
  const [heading, description] = roundContent(view);
  updateText(prompt, heading ?? '');
  updateText(instruction, description);
  renderTimer();
}

function startTable() {
  unsubscriptions.forEach(unsubscribe => unsubscribe?.());
  const capacity = Number(capacityInput.value);
  table = createTable(capacity);
  previousFrame = performance.now();
  const connections = Array.from({ length: capacity }, (_, index) => table.connect(index + 1));
  panels = connections.map((connection, index) => makePanel(index + 1, connection));
  seats.replaceChildren(...panels.map(({ panel }) => panel));
  unsubscriptions = connections.map((connection, index) => connection.subscribe(view => {
    panels[index].render(view);
    if (index === 0) render(view);
  }));
}

function syncClock() {
  const timestamp = performance.now();
  table.advanceBy(timestamp - previousFrame);
  previousFrame = timestamp;
  renderTimer();
}

function tick() {
  syncClock();
  requestAnimationFrame(tick);
}

capacityInput.addEventListener('change', startTable);
restart.addEventListener('click', startTable);
startTable();
requestAnimationFrame(tick);
