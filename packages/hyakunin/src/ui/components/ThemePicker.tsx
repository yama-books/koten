import { useState } from 'preact/hooks';
import { PaletteIcon } from './HeadingIcons.tsx';
import { chooseTheme, savedTheme, themes, type ThemeId } from '../theme.ts';

/** ホームのいちばん下の「色の設定」。配色を 5 つから選ぶ。 */
export function ThemePicker() {
  const [value, setValue] = useState<ThemeId>(savedTheme);
  return <section class="hy-theme-picker" aria-labelledby="hy-theme-title">
    <h2 id="hy-theme-title" class="heading-with-icon"><PaletteIcon />色の設定</h2>
    <fieldset aria-label="配色">
      <div class="hy-theme-options">
        {themes.map(theme => <label key={theme.id} class="hy-theme-option">
          <input type="radio" name="hy-theme" value={theme.id} checked={value === theme.id}
            onChange={() => { setValue(theme.id); chooseTheme(theme.id); }} />
          <span class="hy-theme-swatch" aria-hidden="true" style={{ '--sw-focus': theme.focus, '--sw-soft': theme.soft }} />
          <span class="hy-theme-name">{theme.name}</span>
        </label>)}
      </div>
    </fieldset>
  </section>;
}
