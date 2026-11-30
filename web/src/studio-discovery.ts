import type { NameSearch, SpellingFit } from '../../core/name-search';
import { searchFromFit, type SearchConfig } from '../../core/workbench';
import { DIALS, DIAL_LABELS } from '../../core/profile';
import type { Impression } from '../../core/feelings';

const h = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// A single route from a name to a search, shared by pins and Reverse.
export function mountDiscovery(host: HTMLElement, p: Impression, actions: {
  base: SearchConfig;
  analyze: (mode: string, word: string, options?: Record<string, unknown>) => Promise<any>;
  search: (config: SearchConfig, reference: string) => void;
  details: HTMLElement;
}) {
  let revision = 0, selected = -1, limitation = '';
  const fits = new Map<string, Promise<SpellingFit>>();
  const loading=(reference:string,message:string)=>`<div class="discovery-actions"><button class="primary" disabled>Discover names like ${h(reference)} ↗</button></div><span class="sr-only" role="status">${h(message)}</span>`;
  host.innerHTML = loading(p.word,'Finding settings for this name…');
  const live = (id: number) => host.isConnected && id === revision;
  const failure = (box: HTMLElement, error: unknown, retry: () => void) => {
    box.innerHTML = `<p class="tiny" role="status">${h((error as Error).message)}</p><button class="secondary">Try again</button>`;
    box.querySelector<HTMLButtonElement>('button')!.onclick=retry;
  };
  function ready(fit: SpellingFit, reference: string, exact: boolean) {
    const config = searchFromFit(fit, actions.base);
    const box = host.querySelector<HTMLElement>('.fit-result')!;
    box.innerHTML = `<div class="discovery-actions"><button id="search-from-name" class="primary">Discover names like ${h(reference)} ↗</button></div>`;
    actions.details.innerHTML = `<p class="tiny">${h(reference)} · ${exact?'Exact spelling fit':'Close spelling'}. Estimated recipe.</p><div class="trait-pills"><span>${h(cap(fit.mood))} · 100% of recipe</span></div><dl class="fit-dials">${DIALS.map(d=>`<div><dt>${DIAL_LABELS[d]}</dt><dd>${fit.dials[d]}<small>/10</small></dd></div>`).join('')}</dl><dl class="compact-facts"><div><dt>Letters</dt><dd>${fit.structure.length}</dd></div><div><dt>Vowel groups</dt><dd>${fit.structure.syllables ?? 'Automatic'}</dd></div><div><dt>Opening</dt><dd>${h(fit.structure.opening ?? 'any')}</dd></div><div><dt>Ending</dt><dd>${h(fit.structure.ending ?? 'either')}</dd></div></dl>${limitation?`<p class="tiny">${h(limitation)}</p>`:''}<div class="discovery-actions"><button id="discover-from-fit" class="primary">Discover names like ${h(reference)} ↗</button></div><details><summary>Configuration JSON</summary><pre id="reverse-config">${h(JSON.stringify(config,null,2))}</pre></details>`;
    const discover=()=>actions.search(config,reference);
    box.querySelector<HTMLButtonElement>('#search-from-name')!.onclick=discover;
    actions.details.querySelector<HTMLButtonElement>('#discover-from-fit')!.onclick=discover;
  }
  async function start() {
    const id=++revision;
    try {
      const result: NameSearch = await actions.analyze('discovery',p.word,{phones:p.phones});
      if(!live(id)) return;
      if(result.kind==='exact') {
        host.innerHTML='<div class="fit-result"></div>';
        ready(result.fit,p.word,true);
        return;
      }
      limitation=result.reason;
      host.innerHTML=`<div class="nearby-heading"><h3>Try a close spelling</h3><div class="carousel-controls"><button class="text-button" data-step="-1" aria-label="Previous spelling">←</button><span class="carousel-count"></span><button class="text-button" data-step="1" aria-label="Next spelling">→</button></div></div><p class="discovery-note">No exact fit. Choose a starting point.</p><div class="spelling-rail" role="group" aria-label="Nearby spellings">${result.results.map((item,i)=>`<button class="spelling-card" data-spelling="${i}" aria-pressed="false"><strong>${h(item.word)}</strong><span>${h(item.edits.length?`${item.edits.length} sound ${item.edits.length===1?'change':'changes'}`:'Same sounds')}</span></button>`).join('')}</div><div class="fit-result" aria-live="polite"></div>`;
      if(!result.results.length) {
        actions.details.innerHTML=`<h3>Why no exact fit?</h3><p class="tiny">${h(result.reason)}</p>`;
        host.querySelector('.fit-result')!.innerHTML='<p>No nearby spelling fits the current sound rules. Try another name or pronunciation.</p>';
        host.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b=>b.disabled=true);
        return;
      }
      const alternatives=result.results;
      const buttons=host.querySelectorAll<HTMLButtonElement>('[data-spelling]');
      const rail=host.querySelector<HTMLElement>('.spelling-rail')!;
      const resize=new ResizeObserver(()=>{
        if(!host.isConnected) resize.disconnect();
        else if(selected>=0) rail.scrollTo({left:buttons[selected].offsetLeft,behavior:'instant'});
      });
      resize.observe(rail);
      async function select(index: number, focus=false) {
        selected=Math.max(0,Math.min(alternatives.length-1,index));
        const request=++revision, item=alternatives[selected];
        buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
        const button=buttons[selected], rail=host.querySelector<HTMLElement>('.spelling-rail')!;
        rail.scrollTo({left:button.offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
        if(focus) button.focus({preventScroll:true});
        host.querySelector('.carousel-count')!.textContent=`${selected+1} / ${alternatives.length}`;
        host.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled=selected===0;
        host.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled=selected===alternatives.length-1;
        const box=host.querySelector<HTMLElement>('.fit-result')!;
        actions.details.replaceChildren();
        box.innerHTML=loading(item.word,`Fitting ${item.word}…`);
        try {
          if(!fits.has(item.word)) fits.set(item.word,actions.analyze('fit-search',item.word));
          const fit=await fits.get(item.word)!;
          if(live(request)) ready(fit,item.word,false);
        }catch(error){fits.delete(item.word);if(live(request))failure(box,error,()=>void select(selected));}
      }
      buttons.forEach((button,i)=>button.onclick=()=>void select(i,true));
      host.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button=>button.onclick=()=>void select(selected+Number(button.dataset.step)));
      host.querySelector<HTMLElement>('.spelling-rail')!.onkeydown=event=>{
        const step=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
        if(step){event.preventDefault();void select(selected+step,true);}
      };
      void select(0);
    }catch(error){if(live(id))failure(host,error,()=>void start());}
  }
  void start();
}
