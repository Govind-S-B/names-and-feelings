import { DIALS, DIAL_LABELS, FEEL, MOOD_NAMES, resolveProfile, type MoodMix, type Settings } from '../../core/profile';
import { mixForSettings } from '../../core/workbench';

const cap=(value:string)=>value[0].toUpperCase()+value.slice(1);
const field=(label:string,input:string)=>`<label>${label}${input}</label>`;

export const generatorSettingsShell=()=>`<div id="generator-settings">
  <details class="settings-fold" open><summary>Mood weights</summary><div class="advanced-moods fold-content">${MOOD_NAMES.map(m=>`<label title="${FEEL[m]}"><span>${cap(m)}</span><input data-generator-mood="${m}" aria-label="${cap(m)} weight" type="number" min="0" max="100" step="1" placeholder="–"></label>`).join('')}</div></details>
  <div class="form-grid generator-shape">${field('Letters','<input id="config-length" data-generator-setting="length" type="number" min="3" max="14" step="1">')}${field('Vowel groups',`<select data-generator-setting="syllables"><option value="">Automatic</option>${[1,2,3,4,5].map(n=>`<option>${n}</option>`).join('')}</select>`)}${field('Opening','<select data-generator-setting="opening"><option value="any">Any</option><option value="vowel">Vowel</option><option value="consonant">One consonant</option><option value="cluster">Cluster</option></select>')}${field('Ending','<select data-generator-setting="ending"><option value="">From mood</option><option value="open">Vowel</option><option value="closed">Consonant</option><option value="either">Either</option></select>')}</div>
  <div class="generator-dials">${DIALS.map(d=>`<label>${DIAL_LABELS[d]}<div class="generator-dial-control"><input data-generator-setting="${d}" aria-label="${DIAL_LABELS[d]}" type="number" min="0" max="10" step="0.1" placeholder="From mood"><button class="quiet" data-generator-reset="${d}" type="button" aria-label="Reset ${DIAL_LABELS[d].toLowerCase()} to mood" title="From mood" hidden>↺</button></div></label>`).join('')}</div>
</div>`;

export function renderGeneratorSettings(host: HTMLElement, settings: Settings) {
  const mix=mixForSettings(settings), profile=resolveProfile(settings);
  for(const input of host.querySelectorAll<HTMLInputElement>('[data-generator-mood]')) {
    if(input.hasAttribute('aria-invalid')) continue;
    const value=mix[input.dataset.generatorMood as keyof MoodMix] ?? 0;
    input.value=value?String(Number((value*100).toFixed(6))):'';
    input.closest('label')!.classList.toggle('is-selected',value>0);
  }
  for(const input of host.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-generator-setting]')) {
    if(input.hasAttribute('aria-invalid')) continue;
    const key=input.dataset.generatorSetting as keyof Settings;
    input.value=String(settings[key] ?? (key==='opening'?'any':''));
    if(DIALS.includes(key as typeof DIALS[number])) {
      const dial=key as typeof DIALS[number];
      (input as HTMLInputElement).placeholder=`From mood · ${profile[dial].toFixed(1)}`;
      host.querySelector<HTMLButtonElement>(`[data-generator-reset="${dial}"]`)!.hidden=settings[dial]===undefined;
    }
  }
}

export function bindGeneratorSettings(host: HTMLElement, current:()=>Settings, update:(settings:Settings,source?:HTMLInputElement | HTMLSelectElement)=>void) {
  host.addEventListener('change',event=>{
    const input=event.target as HTMLInputElement | HTMLSelectElement;
    if(input.dataset.generatorMood) {
      const {mood,moodMix,...rest}=current(), mix=mixForSettings(current());
      const selected=input.dataset.generatorMood as keyof MoodMix;
      if(input.value==='') delete mix[selected];
      else mix[selected]=Number(input.value)/100;
      update({...rest,moodMix:mix},input);
    } else if(input.dataset.generatorSetting) {
      const key=input.dataset.generatorSetting as 'length'|'syllables'|'opening'|'ending'|typeof DIALS[number];
      const settings={...current()};
      if(input.value==='') delete settings[key];
      else if(key==='opening' || key==='ending') Object.assign(settings,{[key]:input.value});
      else Object.assign(settings,{[key]:Number(input.value)});
      update(settings,input);
    }
  });
  host.addEventListener('click',event=>{
    const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-generator-reset]');
    if(!button) return;
    const settings={...current()}, dial=button.dataset.generatorReset as typeof DIALS[number];
    delete settings[dial];
    const input=host.querySelector<HTMLInputElement>(`[data-generator-setting="${dial}"]`)!;
    update(settings,input);input.focus();
  });
}
