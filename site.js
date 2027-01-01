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
const langKey = 'link-graph.site.language';
const stateKey = 'link-graph.site.translation';
const versions = all('#lang a');
const lang = document.documentElement.lang;
const isHome = location.pathname.endsWith('/');
let carried;
try {
  const preferred = localStorage.getItem(langKey);
  const target = versions.find(a => a.lang === preferred);
  if (isHome && target && preferred !== lang) {
    location.replace(target.pathname + location.search + location.hash);
  }
  const saved = JSON.parse(sessionStorage.getItem(stateKey));
  sessionStorage.removeItem(stateKey);
  if (saved?.lang === lang && saved.hash === location.hash && Date.now() - saved.time < 30000) carried = saved;
} catch {}

const sections = all('main section');
const folds = all('main details');
function currentAnchor() {
  const pinned = sections.find(section => '#' + section.id === location.hash);
  if (pinned) {
    const box = pinned.getBoundingClientRect();
    if (box.top < innerHeight * 0.68 && box.bottom > Math.min(160,innerHeight * 0.25)) return location.hash;
  }
  const edge = Math.min(innerHeight * 0.34, 240);
  const current = sections.filter(section => section.getBoundingClientRect().top <= edge).at(-1);
  if (current) return '#' + current.id;
  return location.hash === '#aurora' ? '#aurora' : '';
}
function setAnchors() {
  const hash = currentAnchor();
  for (const link of versions) link.hash = hash;
}
setAnchors();
languages.addEventListener('toggle', () => {
  if (languages.open) setAnchors();
});
window.addEventListener('scroll', () => {
  if (languages.open) setAnchors();
}, {passive:true});
versions.forEach(link => link.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  setAnchors();
  languages.open = false;
  try {
    localStorage.setItem(langKey, link.lang);
    if (link.lang !== lang) {
      sessionStorage.setItem(stateKey, JSON.stringify({
        time: Date.now(), lang: link.lang, hash:link.hash,
        tab: get('[role=tab][aria-selected=true]').id,
        expanded: folds.map(item => item.open),
        node: active?.dataset.id,
        task: step, hint: !tasks[step].querySelector('.clue').hidden,
        choice: selected?.dataset.id
      }));
    }
  } catch {}
  if (link.lang === lang) {
    event.preventDefault();
    get('#lang summary').focus({preventScroll:true});
  }
}));
folds.forEach((detail, i) => {if (carried?.expanded?.[i]) detail.open = true;});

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
    active.dataset.name + ' · ' + active.dataset.kind + ' · ' + (connected.size-1) + ' ' + (connected.size === 2 ? hint.dataset.one : hint.dataset.many);
}
nodes.forEach(node => node.onclick = () => practice.hidden ? selectNode(node) : answer(node));
graph.onclick = event => {
  if (practice.hidden && !event.target.closest('button')) selectNode(null);
};
reset.onclick = () => {
  active?.focus({preventScroll:true});
  selectNode(null);
};

const practice = get('.practice');
const tasks = all('.task');
const track = all('.track i');
const statusLine = get('.status');
const nextTask = get('#next');
const clue = get('#clue');
let step = 0, solved = false, selected = null;

function clearAnswer() {
  for (const item of [...nodes,...edges]) item.classList.remove('correct','wrong','dim','connected');
  nodes.forEach(node => node.setAttribute('aria-pressed','false'));
}
function presentTask(index, focus) {
  clearAnswer();
  step = index;
  solved = false;
  selected = null;
  get('.position b').textContent = String(index+1);
  tasks.forEach((task,i) => {
    task.hidden = i !== index;
    task.querySelector('.clue').hidden = true;
    task.querySelector('.explain').hidden = true;
  });
  track.forEach((mark,i)=>{
    mark.classList.toggle('past',i<index);
    mark.classList.toggle('current',i===index);
  });
  graph.classList.remove('answered');
  nodes.forEach(item => item.removeAttribute('aria-disabled'));
  statusLine.textContent = statusLine.dataset.idle;
  statusLine.className = 'status';
  nextTask.hidden = get('.complete').hidden = true;
  clue.hidden = get('.try').hidden = false;
  if (focus) tasks[step].querySelector('h2').focus({preventScroll:true});
}
function answer(node, focus=true) {
  if (solved) return;
  clearAnswer();
  selected = node;
  node.setAttribute('aria-pressed','true');
  const task = tasks[step];
  solved = node.dataset.id === task.dataset.answer;
  statusLine.className = solved ? 'status hit' : 'status miss';
  statusLine.textContent = node.dataset.name + ' · ' + (solved ? statusLine.dataset.hit : statusLine.dataset.miss);
  if (!solved) {
    node.classList.add('wrong');
    return;
  }
  const connections = task.dataset.edges.split(' ');
  for (const edge of edges) {
    const match = connections.includes(edge.dataset.pair);
    edge.classList.toggle('connected',match);
    edge.classList.toggle('dim',!match);
  }
  nodes.forEach(n => n.classList.toggle('dim', !connections.some(edge => edge.includes(n.dataset.id))));
  node.classList.add('correct');
  track[step].className = 'past';
  graph.classList.add('answered');
  nodes.forEach(n => n.setAttribute('aria-disabled', 'true'));
  clue.hidden = get('.try').hidden = task.querySelector('.clue').hidden = true;
  task.querySelector('.explain').hidden = false;
  const last = step === tasks.length - 1;
  nextTask.hidden = last;
  get('.complete').hidden = !last;
  if (focus) (last ? get('#again') : nextTask).focus({preventScroll:true});
}
function setPractice(focus=false) {
  const open = location.hash === '#aurora';
  const leaving = !practice.hidden && !open;
  if (!open && !leaving) return;
  practice.hidden = statusLine.hidden = !open;
  get('.pitch').hidden = get('.demo-tools').hidden = open;
  get('.hero').classList.toggle('training',open);
  selectNode(null);
  clearAnswer();
  graph.classList.remove('answered');
  nodes.forEach(n => n.removeAttribute('aria-disabled'));
  if (open) {
    const index = Number.isInteger(carried?.task) && tasks[carried.task] ? carried.task : 0;
    presentTask(index,focus);
    if (carried?.hint) clue.click();
    if (nodes[carried?.choice]) answer(nodes[carried.choice],false);
  } else if (focus && location.hash === '#top') {
    get('.demo-tools .start').focus({preventScroll:true});
  }
}
function leavePractice() {
  history.replaceState(null, '', location.pathname + location.search + '#top');
  setPractice(true);
  get('.hero').scrollIntoView({block:'start'});
}
get('#leave').onclick = leavePractice;
clue.onclick = () => {
  tasks[step].querySelector('.clue').hidden = false;
  get('.try').hidden = clue.hidden = true;
  nodes[0].focus({preventScroll:true});
};
nextTask.onclick = () => presentTask(step+1,true);
get('#again').onclick = () => presentTask(0,true);
window.addEventListener('hashchange',()=>setPractice(true));
window.addEventListener('pageshow', event => {
  if(event.persisted) languages.open = false;
});
setPractice();
if (practice.hidden && nodes[carried?.node]) selectNode(nodes[carried.node]);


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
  } else if (!dialog.open && !practice.hidden) leavePractice();
  else if (active && !dialog.open) selectNode(null);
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
const previousTab = tabs.find(tab => tab.id === carried?.tab);
if (previousTab) activateTab(previousTab);
carried = null;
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
  let dismiss;
  button.onclick = async () => {
    const note = button.querySelector('span');
    const code = button.parentElement.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.classList.add('copied');
      note.textContent = button.dataset.ok;
    } catch {
      const area = document.createRange();
      area.selectNodeContents(code);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(area);
      note.textContent = button.dataset.select;
    }
    clearTimeout(dismiss);
    dismiss = setTimeout(() => {
      button.classList.remove('copied');
      note.textContent = '';
    }, 1900);
  };
});
