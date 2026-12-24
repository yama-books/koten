import { Phrases } from './Phrases.tsx';
import { useEffect, useState } from 'preact/hooks';
import { MotionDisclosure } from '../ui/motion/MotionDisclosure.tsx';
import { CAT_NAMES, catUrl, chooseCat, myCat, watchCat } from './player-cat.ts';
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

/** The player's own cat as a button that opens the 30 to choose from. `id` names the fold that CatChoices draws. */
export function CatButton({ id, open, onToggle }: { id: string; open: boolean; onToggle: () => void }) {
  const cat = useMyCat();
  return <button id={id + '-trigger'} type="button" class="karuta-profile__cat" aria-label={`猫を選ぶ（いまは${CAT_NAMES[cat - 1]}）`}
    aria-expanded={open} aria-controls={id + '-choices'} onClick={onToggle}><ProfileCat cat={cat} />
    <svg class="karuta-profile__edit" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17l.8-3.4 7-7 2.6 2.6-7 7zM13.2 8.2l2.6 2.6" /></svg></button>;
}

export function CatChoices({ id, open, onChosen }: { id: string; open: boolean; onChosen?: () => void }) {
  const cat = useMyCat();
  return <MotionDisclosure open={open} id={id + '-choices'} triggerId={id + '-trigger'} lazy>
    <ul class="karuta-cat-choices">{CAT_NAMES.map((name, index) => <li key={name}>
      <button type="button" aria-label={name} aria-pressed={cat === index + 1} onClick={() => { chooseCat(index + 1); onChosen?.(); }}>
        <ProfileCat cat={index + 1} /></button>
    </li>)}</ul>
  </MotionDisclosure>;
}

/** The player's own cat and name. A tap on the cat opens all 30 to choose from; the name cannot be chosen. */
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
