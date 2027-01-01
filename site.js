const get = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const nav = get('nav');
const toggle = get('#toggle');
const languages = get('#lang');

function menu(open) {
  toggle.setAttribute('aria-expanded', open);
  nav.classList.toggle('open', open);
  if (open) languages.open = false;
}

toggle.onclick = () => menu(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (!languages.contains(event.target)) languages.open = false;
  if (!toggle.contains(event.target)) menu(false);
});
function setAnchors() {
  all('#lang a').forEach(a => a.hash = location.hash);
}
setAnchors();
window.addEventListener('hashchange', setAnchors);
languages.addEventListener('toggle', () => {
  if (languages.open) {
    const sections = all('section').filter(el => el.getBoundingClientRect().top <= innerHeight / 3);
    all('#lang a').forEach(a => a.hash = sections.at(-1)?.id || '');
  }
});
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const anchor = get('nav a[href="#' + entry.target.id + '"]');
    anchor?.classList.toggle('active', entry.isIntersecting);
  }
}, {rootMargin:'-20% 0px -65% 0px'});
all('main section').forEach(section => observer.observe(section));

const graph = get('.graph');
const nodes = all('.node');
const edges = all('[data-pair]');
const hint = get('.hint span');
const promptText = hint.textContent;
const reset = get('.hint button');
let active = null;

function selectNode(node) {
  active = node === active ? null : node;
  const id = active?.dataset.id;
  const connected = new Set([id]);
  edges.forEach(edge => {
    const pair = edge.dataset.pair;
    const match = pair.includes(id);
    edge.classList.toggle('dim', !!active && !match);
    edge.classList.toggle('connected', match);
    if (match) connected.add(pair.replace(id, ''));
  });
  for (const el of nodes) {
    el.setAttribute('aria-pressed', el === active);
    el.classList.toggle('dim', !!active && !connected.has(el.dataset.id));
  }
  reset.hidden = !active;
  hint.textContent = !active ? promptText :
    active.textContent.trim() + ' · ' + active.dataset.kind + ' · ' + hint.dataset.count + ' ' + (connected.size-1);
}
nodes.forEach(node => node.onclick = () => selectNode(node));
graph.onclick = event => {
  if (!event.target.closest('button')) selectNode(null);
};
reset.onclick = () => {
  active?.focus({preventScroll:true});
  selectNode(null);
};

function drawNetwork() {
  const canvas = get('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  ctx.setTransform(canvas.width/990,0,0,canvas.height/748.8,canvas.width/6,canvas.height*11/72);
  let seed = 1340;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const colors = ['#9d87ff','#7d9eff','#6ea0ff','#b49aff','#9d8aff'];
  const points = nodes.map(node => ({
    x:parseFloat(node.style.getPropertyValue('--x'))*6.6,
    y:parseFloat(node.style.getPropertyValue('--y'))*5.2,
    color:node.style.getPropertyValue('--ink')
  }));
  function dot(x,y,r,color,alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fill();
  }
  function line(a,b,opacity) {
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = a.color;
    ctx.lineWidth = .85;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    ctx.stroke();
  }
  const inCore = (x,y) => Math.hypot((x-330)/220,(y-241)/175) < 1;
  for (let i=0;i<600;i++) {
    const x = random()*978-161, y = random()*744-111;
    dot(x,y,random()*1.25,colors[i%5],.1+.65*random());
  }
  for (let i=0;i<163;i++) {
    const x=random()*911-120, y=random()*700-92;
    if (points.some(p=>Math.hypot(p.x-x,p.y-y)<34)) continue;
    if (inCore(x,y) && random()<.7) continue;
    const color=colors[i%5];
    points.push({x,y,color,r:.9+3.1*random()**2});
  }
  points.forEach((p,i)=>{
    const near=points.filter(q=>q!==p).map(q=>({q,d:Math.hypot(p.x-q.x,p.y-q.y)}))
      .sort((a,b)=>a.d-b.d).slice(0,i<7?5:3);
    for(const {q,d} of near) {
      if(d<155) line(p,q,(i < 7 ? .34 : .24)*(1-d/210));
    }
    if(i<7)return;
    const bright = !inCore(p.x,p.y) && random()>.73;
    if (bright) {
      dot(p.x,p.y,p.r*2.7,p.color,.07);
      dot(p.x,p.y,p.r*1.65,p.color,.15);
    }
    dot(p.x,p.y,p.r,p.color,bright ? .97 : .5);
  });
}
drawNetwork();
let redraw;
window.addEventListener('resize',()=>{
  clearTimeout(redraw);
  redraw=setTimeout(drawNetwork,110);
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  if (languages.open) {
    languages.open=false;
    get('#lang summary').focus();
  } else if (nav.classList.contains('open')) {
    menu(false);
    toggle.focus();
  } else if (active && !dialog.open) selectNode(null);
});

const tabs = all('[role="tab"]');
function activateTab(tab) {
  tabs.forEach(el => {
    el.setAttribute('aria-selected', el===tab);
    el.tabIndex = el===tab ? 0 : -1;
    document.getElementById(el.getAttribute('aria-controls')).hidden = el!==tab;
  });
}
tabs.forEach((tab,i) => {
  tab.onclick = () => activateTab(tab);
  tab.onkeydown = event => {
    const index = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1}[event.key];
    if (index===undefined) return;
    event.preventDefault();
    const next = tabs[(index+tabs.length)%tabs.length];
    activateTab(next);
    next.focus();
  };
});
const dialog = get('dialog');
all('.shot').forEach(link => link.addEventListener('click', event => {
  if(!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  const img = get('dialog img');
  img.src = link.href;
  img.alt = link.querySelector('img').alt;
  dialog.showModal();
  dialog.scrollLeft = 0;
}));
dialog.onclick = event => {
  if (event.target===dialog || event.target.closest('button')) dialog.close();
};
all('.copy').forEach(button => {
  button.onclick = async () => {
    const code = button.parentElement.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.classList.add('copied');
      setTimeout(() => button.classList.remove('copied'), 1800);
    } catch {
      const area = document.createRange();
      area.selectNodeContents(code);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(area);
    }
  };
});
