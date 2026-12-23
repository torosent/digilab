import { correctPixel } from './lut.js';
import { drawStamp } from './stamp.js';

export const filters = [
  ['Original','The photo as you chose it.',null,0],
  ['Pocket ’03','Punchy blues and a hint of digital grain.','DigiLab',22],
  ['Direct Flash','Bright highlights and slightly darker corners.','DigiLab',10,{flash:75,vignette:42}],
  ['Summer CCD','Golden light, soft contrast and turquoise blues.','DigiLab',15],
  ['Night Shot','Deep blue shadows, cool highlights and coarse grain.','DigiLab',42],
  ['Soft Silver','Soft black and white with lifted shadows.','DigiLab',17],
  ['FXN R','Warm highlights, cool shadows and gentle film grain.','Everyday',18],
  ['CPM35 Y2K','A burst of flash against dark, muted edges.','Y2K digicam',12,{flash:85,vignette:68}],
  ['GRN Teal Negative','Cool cyan shadows and muted reds.','Everyday',20],
  ['K Funs','Punchy colors, direct flash and grainy shadows.','Disposable cam',48,{flash:48,leak:15,vignette:31}],
  ['FC 100','Fine grain, clean greens and natural daylight.','Everyday',9],
  ['Inst M','Milky blacks, soft peach tones and pastel blues.','Instant print',14],
  ['H 500C','Clean neutrals and deep shadows for architecture.','Medium format',6],
  ['FQS 1986','Direct flash, amber tones and a light leak on the left.','Disposable cam',52,{flash:54,leak:60,vignette:42}],
  ['CCD 2000','Cool flash, vivid reds and shadowed edges.','Y2K digicam',15,{flash:58,vignette:39}],
  ['H Glow','Soft highlights, rosy mist and a warm light leak.','Lo-fi dream',14,{bloom:85,leak:32,vignette:32}],
  ['Pola N','Faded color, olive shadows and soft corners.','Instant print',23,{vignette:38}],
  ['DV Camcorder','Scan lines and displaced color channels on a still frame.','VCR camcorder',21],
  ['LM Street','Hard contrast with desaturated urban colors.','Everyday',30],
  ['RZ 67','Rich reds with a soft, neutral highlight roll-off.','Medium format',8],
  ['Slide Projector','Brilliant slide colors with darkened edges.','Retro slide',20,{vignette:78}],
  ['FN 1600','Cool night shadows, coarse grain and red halos around lights.','Night film',60,{leak:24,bloom:44}]
];

// Display order is independent of the recipe IDs used for rendering and calibration.
export const filterOrder = filters.map((_, i) => i).sort((a, b) =>
  Number(filters[a][2] === 'DigiLab') - Number(filters[b][2] === 'DigiLab'));

export function presetEffects(index) {
  return { grain: filters[index][3], flash: 0, leak: 0, bloom: 0, vignette: 0, ...filters[index][4] };
}

export function hasEdits(index, amount, effects = presetEffects(index), stamp = null) {
  return !!stamp || (index === 0 ? Object.values(effects).some(value => value > 0) : amount > 0);
}

// Smooth the toe and shoulder, retaining separation in the brightest tones.
function filmCurve(black, white, warmth, contrast) {
  return Float32Array.from({length: 256}, (_, i) => {
    const t = i / 255;
    const mid = 4 * t * (1 - t);
    return black + (white - black) * t + mid * (warmth + contrast * (2 * t - 1));
  });
}

const film = {
  6: [filmCurve(4, 251, 10, 4), filmCurve(9, 247, 4, 4), filmCurve(14, 241, -4, 3)],
  9: [filmCurve(4, 251, 9, 14), filmCurve(7, 248, 6, 13), filmCurve(8, 243, -5, 12)],
  10: [filmCurve(5, 250, 1, 7), filmCurve(7, 251, 4, 7), filmCurve(8, 246, 1, 7)],
  21: [filmCurve(3, 249, -23, 21), filmCurve(7, 230, -9, 16), filmCurve(27, 206, 4, 8)]
};
export function createCanvas(w,h){
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Interpolate a small light map instead of retaining another full-size RGBA frame.
function bloomSampler(input, width, height) {
  const scale = Math.min(1, 80 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(input, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const light = Float32Array.from({length:w*h}, (_, p) =>
    (.27*data[p*4]+.64*data[p*4+1]+.09*data[p*4+2])/255);
  return (u, v) => {
    const x = Math.max(0, Math.min(w - 1, u * w - .5));
    const y = Math.max(0, Math.min(h - 1, v * h - .5));
    const left = Math.floor(x), top = Math.floor(y);
    const right = Math.min(left + 1, w - 1), bottom = Math.min(top + 1, h - 1);
    const dx = x - left, dy = y - top;
    const a = light[top*w+left]*(1-dx) + light[top*w+right]*dx;
    const b = light[bottom*w+left]*(1-dx) + light[bottom*w+right]*dx;
    return a*(1-dy) + b*dy;
  };
}

export function renderLook(input, dest, index, amount=100, lut, effects=presetEffects(index), stamp=null){
  const w = dest.width, h = dest.height;
  const ctx = dest.getContext('2d',{willReadFrequently:true});
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(input,0,0,w,h);
  if(hasEdits(index, amount, effects)) {
    const pixels = ctx.getImageData(0,0,w,h);
    const glow = effects.bloom ? bloomSampler(input,w,h) : null;
    applyLook(pixels.data, w, h, index, amount, glow, lut, effects);
    ctx.putImageData(pixels,0,0);
  }
  if(stamp) drawStamp(ctx, stamp);
}

export function applyLook(d, w, h, index, amount, glow, lut, effects=presetEffects(index)){
  const { grain, flash, leak, bloom, vignette } = effects;
  const curve = film[index];
  const leakAt = leak && Float32Array.from({length:w}, (_, col) =>
    leak * 1.8 * Math.exp(-24 * ((col + .5) / w - .01) ** 2));
  let seed = 171;
  for(let i=0; i<d.length; i+=4){
    const r=d[i],g=d[i+1],b=d[i+2],l=.27*r+.64*g+.09*b;
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    const tone = l/255;
    const n = (seed/4294967296-.5)*grain*(curve ? 1-.8*tone*tone*tone : 1);
    const x=(i/4%w+.5)/w-.5,y=(Math.floor(i/4/w)+.5)/h-.5,edge=x*x+y*y;
    let R=r,G=g,B=b;
    if(curve){
      const saturation = index===9 ? .32 : index===10 ? .1 : 0;
      R=curve[0][r]+saturation*(r-l);
      G=curve[1][g]+saturation*(g-l);
      B=curve[2][b]+saturation*(b-l);
    }else if(index===1){
      R=1.45*r-.23*l-24; G=1.32*g-.16*l-15; B=1.49*b-.26*l-7;
    }else if(index===2){
      R=r*1.16-13; G=g*1.15-15; B=b*1.12-15;
    }else if(index===3){
      const blue=Math.max(0,b-r);
      R=1.08*r-.12*l+24-blue*.48; G=.94*g+14+blue*.31; B=.81*b+17-.065*r;
    }else if(index===4){
      R=r*.86-27; G=g*.97+5; B=b*1.03+30;
    }else if(index===5){
      R=G=B=l*.91+18;
    }else if(index===7){
      R=1.3*r-38; G=1.32*g-43; B=1.34*b-32;
    }else if(index===8){
      R=r*.86-6; G=.95*g+24; B=.92*b+30;
    }else if(index===11){
      R=.69*r+.09*l+59; G=.66*g+.1*l+47; B=.76*b+52;
    }else if(index===12){
      R=.91*r+.24*l-18; G=.9*g+.23*l-16; B=.92*b+.22*l-19;
    }else if(index===13){
      R=r+29; G=.91*g+18; B=.77*b+7;
    }else if(index===14){
      R=1.51*r-.19*l-34; G=1.22*g-.12*l-11; B=1.32*b-.13*l+3;
    }else if(index===15){
      R=r*.97+18; G=g*.93+7; B=b*.96+14;
    }else if(index===16){
      R=.88*r+36; G=.9*g+43; B=.78*b+31;
    }else if(index===17){
      const shift=Math.max(1,Math.round(w/280)),line=Math.floor((y+.5)*Math.min(h,390))%2?14:-14;
      R=(i/4%w+shift<w?d[i+shift*4]:r)*.83+line+11; G=.95*g+line+6; B=b+line+15;
    }else if(index===18){
      R=.46*r+.9*l-43; G=.46*g+.89*l-41; B=.45*b+.84*l-34;
    }else if(index===19){
      R=1.25*r-.24*l+7; G=1.12*g-.18*l+7; B=1.02*b-.11*l+10;
    }else if(index===20){
      R=(1.26*r-.13*l)*1.16; G=(1.12*g-.06*l)*1.16; B=(1.25*b-.21*l)*1.16;
    }
    if(flash){
      const light = (flash / 100) / (1 + 12 * edge);
      const gain = 1 + light * .85 * (1 - tone);
      R=R*gain+5*light; G=G*gain+5*light; B=B*gain+7*light;
    }
    if(bloom){
      const haze = index===15 ? .16 : index===21 ? .06 : 0;
      const glowLevel = glow(x+.5,y+.5);
      const light = bloom/100 * (haze + .65*glowLevel**2);
      R+=(255-R)*light; G+=(255-G)*light; B+=(255-B)*light;
      if(index===21) R+=bloom*1.8*Math.max(0,glowLevel-tone);
    }
    if(vignette){
      const shade = 1 - vignette/100 * (1 - 1/(1+15*edge*edge));
      R*=shade; G*=shade; B*=shade;
    }
    if(leak){
      const light=leakAt[i/4%w]*(1-.7*y*y);
      R+=light; G+=light*.32; B+=light*.08;
    }
    d[i]=R+n; d[i+1]=G+n; d[i+2]=B+n;
    if(lut) correctPixel(d, i, lut);
    if(index && amount<100){
      d[i]=r+(d[i]-r)*amount/100;
      d[i+1]=g+(d[i+1]-g)*amount/100;
      d[i+2]=b+(d[i+2]-b)*amount/100;
    }
  }
}
