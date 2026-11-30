import type { configurationChips } from '../../core/workbench';

export function mountConfigChips(host: HTMLElement, open: (section?: string) => void) {
  let value = '', chips: ReturnType<typeof configurationChips> = [];
  function fit() {
    const buttons=[...host.querySelectorAll<HTMLButtonElement>('[data-section]')];
    const more=host.querySelector<HTMLButtonElement>('[data-overflow]');
    if(!more || !host.clientWidth) return;
    buttons.forEach(b=>b.hidden=false);more.hidden=true;
    const gap=6, widths=buttons.map(b=>b.getBoundingClientRect().width);
    if(widths.reduce((n,w)=>n+w+gap,-gap)<=host.clientWidth) return;
    more.textContent=`+${buttons.length}`;more.hidden=false;
    const available=host.clientWidth-more.getBoundingClientRect().width-gap;
    let used=0,shown=0;
    for(const width of widths) {if(used+width>available)break;used+=width+gap;shown++;}
    buttons.forEach((b,i)=>b.hidden=i>=shown);
    more.textContent=`+${buttons.length-shown}`;
    more.setAttribute('aria-label',`Tune ${buttons.length-shown} more settings: ${chips.slice(shown).map(c=>c.label).join(', ')}`);
  }
  new ResizeObserver(fit).observe(host);
  void document.fonts.ready.then(fit);
  return (next: ReturnType<typeof configurationChips>) => {
    const key=JSON.stringify(next);
    if(key!==value) {
      value=key;chips=next;host.replaceChildren();
      for(const chip of chips) {
        const button=document.createElement('button');button.type='button';button.dataset.section=chip.section;
        button.textContent=chip.label;button.setAttribute('aria-controls','composer-wrap');
        button.onclick=()=>open(chip.section);host.append(button);
      }
      const more=document.createElement('button');more.type='button';more.dataset.overflow='';more.textContent='+';
      more.setAttribute('aria-controls','composer-wrap');more.onclick=()=>open();host.append(more);
    }
    fit();
  };
}
