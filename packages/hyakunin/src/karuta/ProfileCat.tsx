import { Phrases } from './Phrases.tsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { CAT_NAMES, catParts, catUrl, chooseCat, FLOWER_COUNT, FLOWER_NAMES, FLOWER_READINGS, flowerCat, myCat, watchCat } from './player-cat.ts';
import { myNameCode } from './player-name.ts';
import { PlayerName } from './PlayerName.tsx';

/** A player's cat. The name beside it says who it is, so the picture is not read out. */
export function ProfileCat({ cat }: { cat: number }) {
  return <img class="karuta-cat" src={catUrl(cat)} alt="" aria-hidden="true" width="192" height="192" draggable={false} />;
}

/** The cat in use, also when it is changed at another place on the screen. */
function useMyCat(): number {
  const [cat, setCat] = useState(myCat);
  useEffect(() => watchCat(() => setCat(myCat())), []);
  return cat;
}

/** The cat's name read out on the button, with its flower if it wears one. */
function catLabel(cat: number): string {
  const { coat, flower } = catParts(cat);
  return CAT_NAMES[coat - 1] + (flower ? `・${FLOWER_NAMES[flower - 1]}` : '');
}

/** The player's own cat as a button that opens the choices. `id` names the fold that CatChoices draws. */
export function CatButton({ id, open, onToggle }: { id: string; open: boolean; onToggle: () => void }) {
  const cat = useMyCat();
  return <button id={id + '-trigger'} type="button" class="karuta-profile__cat" aria-label={`猫を選ぶ（いまは${catLabel(cat)}）`}
    aria-expanded={open} aria-controls={id + '-choices'} onClick={onToggle}><ProfileCat cat={cat} />
    <svg class="karuta-profile__edit" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17l.8-3.4 7-7 2.6 2.6-7 7zM13.2 8.2l2.6 2.6" /></svg></button>;
}

/** How long the reading of a chosen flower stays before the choices close. */
export const FLOWER_READING_MS = 1800;

/** The bubble over a chosen flower with how its name reads, kept inside the list at the edges. */
function FlowerReading({ flower }: { flower: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [reading, usual] = FLOWER_READINGS[flower - 1];
  useLayoutEffect(() => {
    const bubble = ref.current, item = bubble?.parentElement, list = bubble?.closest('ul');
    if (!bubble || !item || !list) return;
    // The bubble pops up from nothing, so its drawn box is still tiny here: measure its laid-out width instead.
    const slot = item.getBoundingClientRect(), edge = list.getBoundingClientRect();
    const middle = slot.left + slot.width / 2, half = bubble.offsetWidth / 2;
    const shift = Math.max(0, edge.left - (middle - half)) - Math.max(0, middle + half - edge.right);
    bubble.style.setProperty('--shift', `${shift}px`);
  }, [flower]);
  return <span ref={ref} class="karuta-flower-reading" role="status">
    {reading && <b>{reading}</b>}{usual && <b>{usual}</b>}{!reading && !usual && <b>{FLOWER_NAMES[flower - 1]}</b>}
  </span>;
}

const FLOWERS = Array.from({ length: FLOWER_COUNT + 1 }, (_, flower) => flower);

/** First the 30 cats, then that cat with no flower or one of the 50. A cat keeps its flower until another is chosen. */
export function CatChoices({ id, open, onChosen }: { id: string; open: boolean; onChosen?: () => void }) {
  const cat = useMyCat();
  const { coat, flower } = catParts(cat);
  const [flowers, setFlowers] = useState(false);
  const [told, setTold] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { if (!open) { setFlowers(false); setTold(null); } }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);
  /** A chosen flower shows how its name reads for a moment before the choices close. */
  const choose = (choice: number) => {
    chooseCat(flowerCat(coat, choice));
    clearTimeout(timer.current);
    if (!choice) { setTold(null); onChosen?.(); return; }
    setTold(choice);
    timer.current = setTimeout(() => { setTold(null); onChosen?.(); }, FLOWER_READING_MS);
  };
  return <MotionDisclosure open={open} id={id + '-choices'} triggerId={id + '-trigger'} lazy>
    {flowers
      ? <><button type="button" class="karuta-cat-back" onClick={() => setFlowers(false)}>‹ 猫</button>
        <ul class="karuta-cat-choices karuta-cat-choices--flowers">{FLOWERS.map((choice) => <li key={choice}>
          <button type="button" aria-label={choice ? FLOWER_NAMES[choice - 1] : '花なし'} aria-pressed={flower === choice}
            onClick={() => choose(choice)}><ProfileCat cat={flowerCat(coat, choice)} />
            <span class="karuta-cat-choices__name">{choice ? FLOWER_NAMES[choice - 1] : 'なし'}</span></button>
          {told === choice && <FlowerReading flower={choice} />}
        </li>)}</ul></>
      : <ul class="karuta-cat-choices">{CAT_NAMES.map((name, index) => <li key={name}>
        <button type="button" aria-label={name} aria-pressed={coat === index + 1}
          onClick={() => { chooseCat(flowerCat(index + 1, flower)); setFlowers(true); }}><ProfileCat cat={index + 1} /></button>
      </li>)}</ul>}
  </MotionDisclosure>;
}

/** The player's own cat and name. A tap on the cat opens the cats, then the flowers, to choose from; the name cannot be chosen. */
export function MyProfile({ shown }: { /** Whether other people will see it. */ shown: boolean }) {
  const [open, setOpen] = useState(false);
  return <section class="karuta-profile" aria-label="あなたの猫と名前">
    <div class="karuta-profile__row">
      <CatButton id="karuta-cat" open={open} onToggle={() => setOpen(!open)} />
      <p class="karuta-my-name"><PlayerName code={myNameCode()} /></p>
    </div>
    {shown && <p class="karuta-profile__note"><Phrases>猫と名前は対戦相手に表示されます</Phrases></p>}
    <CatChoices id="karuta-cat" open={open} />
  </section>;
}
