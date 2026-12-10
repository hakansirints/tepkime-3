/* Observation strip: never opens by itself, shows whether the mixture is still changing,
 * glows only once it has come to rest; wide screens open the card as a side panel. */
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
let now = 0, nextTimer = 0, chip = null, button, dock, card, settled = false, wide = true, refreshes = 0;
const timers = new Map();
const classes = new Set();
const content = {scrollTop:27};
const document = {
  querySelector(selector) {
    if (selector === '#app #observationCard') return card;
    if (selector === '#app .observation-live-dock') return dock;
    return null;
  },
  createElement() {return {setAttribute(){}, remove(){dock=null;}};}
};
function makeChip() {
  const attrs = {};
  return {innerHTML:'', title:'', setAttribute(k,v){attrs[k]=v;}, getAttribute:k=>attrs[k]??null, remove(){chip=null;}, get phase(){return attrs['data-phase'];}};
}
card = {
  classList:{toggle(k,on){on?classes.add(k):classes.delete(k);},add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},
  parentNode:{appendChild(el){dock=el;}},
  querySelector(selector) {
    return selector === '.observation-status' ? chip : selector === '.observation-peek-toggle' ? button : selector === '.prediction-content' ? content : null;
  },
  insertAdjacentHTML(position, html) {
    if (html.includes('observation-status')) chip = makeChip();
    if (html.includes('observation-peek-toggle')) button={listeners:{},attrs:{},innerHTML:'',setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;},removeAttribute(k){delete this.attrs[k];},focus(){},addEventListener(type,fn){this.listeners[type]=fn;}};
  }
};
const c={document,Date:{now:()=>now},MebiSVG:{icon:()=>''},MebiExperiment:{cardHTML:()=>'',paint(){}},
  LabScene:{available:true,reactionStatus:()=>({settled}),refreshLayout(){refreshes++;}},
  matchMedia:q=>({matches:/min-width/.test(q) ? wide : false}),
  setTimeout(fn,delay){const id=++nextTimer;timers.set(id,{fn,at:now+delay});return id;},clearTimeout:id=>timers.delete(id)};
c.window=c;
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../js/floating-cards.js'),'utf8'),c);
function advance(ms) {
  const end = now + ms;
  for (;;) {
    const due = [...timers].filter(([,t]) => t.at <= end).sort((a,b) => a[1].at - b[1].at)[0];
    if (!due) break;
    timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn();
  }
  now = end;
}
let stopped = 0;
function clickPeek(){button.listeners.click({stopPropagation(){stopped++;}});}
const s={screen:'lab',labStep:'observed',observation:{attemptId:'first'},benchAttention:true,activeReaction:{typeCategory:'ppt'}};
c.TepkimeArenasi={state:s};
const api=c.MebiFloatingCards;

// 1. While the mixture changes: collapsed, "Değişim sürüyor…", no glow, never opens by itself.
api.wire(s);assert(api.isCollapsed());assert(chip);assert.equal(chip.phase,'running');assert(/Değişim sürüyor/.test(chip.innerHTML));
assert(!classes.has('is-attention-pulse'),'No glow while the mixture is still changing');
advance(20000);assert(api.isCollapsed(),'The card never opens by itself');assert.equal(chip.phase,'running');
// 2. A long process is labelled slow, still without opening.
advance(26000);assert.equal(chip.phase,'slow');assert(api.isCollapsed());
// 3. Once the mixture rests: "Değişim durdu", a short glow, polling stops, still collapsed.
settled=true;advance(500);assert.equal(chip.phase,'ready');assert(/Değişim durdu/.test(chip.innerHTML));
assert(classes.has('is-attention-pulse'),'Glow once the mixture rests');assert.equal(timers.size,0,'Polling stops when ready');
advance(60000);assert(api.isCollapsed());api.wire(s);assert(!classes.has('is-attention-pulse'),'Glow is short-lived');
// The wording never reveals the reaction type.
assert(!/Tepkime/.test(chip.innerHTML));
// 4. Wide screens open the card centred too (no side panel, no live data dock), like the prediction card.
clickPeek();assert.equal(stopped,1,'One click must not bubble into the app reopen action');
assert(!api.isCollapsed());assert(!classes.has('is-side'));assert(!api.isSide());assert(!dock,'Live data card is hidden behind the opened card');
assert(!chip,'Status chip belongs to the strip only');assert(refreshes>0);
content.scrollTop=27;clickPeek();assert(api.isCollapsed());assert(!classes.has('is-side'));assert(dock);
content.scrollTop=0;clickPeek();assert.equal(content.scrollTop,27,'Scroll restored on reopening');clickPeek();
// 5. Narrow screens open the full card as before (no side panel, no dock).
wide=false;api.expand(s);assert(!api.isCollapsed());assert(!classes.has('is-side'));assert(!dock);
api.collapse(s);assert(api.isCollapsed());
// 6. A new attempt starts again in the running state; leaving the lab stops polling.
settled=false;s.observation.attemptId='second';button=null;api.wire(s);assert(api.isCollapsed());assert.equal(chip.phase,'running');assert.equal(timers.size,1);
s.screen='pool';api.wire(s);assert.equal(timers.size,0);
// 7. Without a 3D scene the mixture counts as resting at once.
s.screen='lab';s.observation.attemptId='third';c.LabScene.available=false;button=null;api.wire(s);assert.equal(chip.phase,'ready');
console.log(JSON.stringify({passed:true,checks:['never auto-opens','running → slow → ready status','glow only after the mixture rests and briefly','neutral wording','click handled once','centred card on wide screens hides the live data card','scroll restored','full card on narrow screens','new attempt restarts status','no 3D scene counts as resting']}));
