// OKLab tone adjustment keeps the reference hue; reduce chroma to stay in sRGB.
export function tone(hex:string, light:number, chroma=1) {
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  const a=(1.9779984951*l-2.428592205*m+.4505937099*s)*chroma;
  const bb=(.0259040371*l+.7827717662*m-.808675766*s)*chroma;
  const rgb=(scale:number)=> {
    const L=(light+.3963377774*a*scale+.2158037573*bb*scale)**3;
    const M=(light-.1055613458*a*scale-.0638541728*bb*scale)**3;
    const S=(light-.0894841775*a*scale-1.291485548*bb*scale)**3;
    return [4.0767416621*L-3.3077115913*M+.2309699292*S,-1.2684380046*L+2.6097574011*M-.3413193965*S,-.0041960863*L-.7034186147*M+1.707614701*S];
  };
  let scale=1, values=rgb(scale);
  for(let i=0;i<40 && values.some(v=>v<0||v>1);i++){scale*=.9;values=rgb(scale);}
  return '#'+values.map(v=>Math.round(255*(v<=.0031308?12.92*v:1.055*Math.max(0,v)**(1/2.4)-.055))).map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join('').toUpperCase();
}
