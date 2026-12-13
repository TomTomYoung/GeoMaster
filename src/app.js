import { Renderer } from './renderer.js';
import { InteractionController } from './interaction.js';
import { toolNames, coord, measure, validateScene, isStraight, point } from './geometry.js';

const $=id=>document.getElementById(id);
const canvas=$('geometry-canvas');
const renderer=new Renderer(canvas);
const tools=[...document.querySelectorAll('[data-tool]')];
const help={
  select:'図形を選んで移動します。選択中の端点は個別に動かせます。',
  point:'点を置く位置を選んでください。',
  circle:'円の中心を選んでください。',
  pan:'作図面をドラッグして移動します。',
};
const controller=new InteractionController(canvas,renderer,update);
let previousObjects, previousSelection;

function update(c) {
  const active=c.objects[c.selected];
  const hint=c.anchor ? (c.tool==='circle'?'円周上の点を選んでください。':'2点目を選んでください。') :
    help[c.tool] || '1点目を選んでください。';
  $('status').textContent=c.message || hint;
  $('cursor').textContent=c.pointer?coord(c.pointer):'';
  $('zoomText').textContent=Number((100*renderer.camera.zoom).toPrecision(3))+'%';
  $('cancel').disabled=!c.anchor;
  $('undo').disabled=!c.anchor && !c.past.length;
  $('redo').disabled=!!c.anchor || !c.future.length;
  $('clear').disabled=!c.objects.length && !c.anchor;
  for (const btn of tools) btn.setAttribute('aria-pressed',btn.dataset.tool===c.tool);
  canvas.style.cursor=c.tool==='pan'?'grab':c.tool==='select'?'default':'crosshair';
  $('info').textContent=active?measure(active):'図形を描くか、作例を開いてください。';
  if (previousObjects===c.objects && previousSelection===c.selected) return;
  previousObjects=c.objects;
  previousSelection=c.selected;
  $('object-count').textContent=c.objects.length+'個';
  const name=(obj,i)=>(i+1)+'　'+toolNames[obj.type]+(obj.label?' '+obj.label:'');
  $('objects').replaceChildren(new Option('図形を選択',-1),...c.objects.map((o,i)=>new Option(name(o,i),i)));
  $('objects').value=c.selected;
  $('edit').hidden=!active;
  $('construction').hidden=!active || active.type==='point';
  if (!active) return;
  $('fields').replaceChildren();
  const field=(title,key,value)=>{
    const label=document.createElement('label'), input=document.createElement('input');
    label.textContent=title;
    input.name=key;
    if (key!=='label') { input.type='number'; input.step='any'; input.required=true; }
    input.value=value;
    label.append(input);
    $('fields').append(label);
  };
  const pair=(prefix,k,p)=>{
    field(prefix+' X',k+'.x',p.x);
    field(prefix+' Y',k+'.y',p.y);
  };
  if (active.type==='point') {
    pair('点','p',active.p);
    field('名前','label',active.label||'');
  } else if (active.type==='circle') {
    pair('中心','center',active.center);
    field('半径','radius',active.radius);
  } else {
    pair('始点','a',active.a);
    pair('第2点','b',active.b);
  }
  $('midpoint').hidden=!isStraight(active);
  $('other').replaceChildren(...c.objects.flatMap((o,i)=>{
    if (i===c.selected || (active.type==='circle' && o.type==='point')) return [];
    return [new Option(name(o,i),i)];
  }));
  updateConstruction();
}
function updateConstruction() {
  const obj=controller.objects[controller.selected];
  const other=controller.objects[$('other').value];
  $('other').disabled=!other;
  $('cross').disabled=!other || other.type==='point';
  $('perpendicular').disabled=$('parallel').disabled=!obj || !isStraight(obj) || other?.type!=='point';
}
$('edit').onsubmit=e=>{
  e.preventDefault();
  const next=controller.objects.slice();
  const obj=structuredClone(next[controller.selected]);
  for (const input of $('fields').querySelectorAll('input')) {
    const [key,axis]=input.name.split('.');
    if (axis) obj[key][axis]=input.valueAsNumber;
    else obj[key]=key==='label'?input.value:input.valueAsNumber;
  }
  next[controller.selected]=obj;
  controller.replace(next,controller.selected);
};
$('objects').onchange=e=>controller.select(Number(e.target.value));
$('other').onchange=updateConstruction;
for (const action of ['midpoint','cross','parallel','perpendicular']) {
  $(action).onclick=()=>controller.construct(action,Number($('other').value));
}
for (const btn of tools) btn.onclick=()=>controller.setTool(btn.dataset.tool);
$('undo').onclick=()=>controller.undo();
$('redo').onclick=()=>controller.redo();
$('delete').onclick=()=>controller.remove();
$('cancel').onclick=()=>controller.cancel();
$('clear').onclick=()=>controller.replace([]);
$('fit').onclick=()=>{ renderer.fit(controller.objects); controller.render(); };
$('reset-view').onclick=()=>{ renderer.fit([]); controller.render(); };
$('in').onclick=()=>controller.zoom(1.25);
$('out').onclick=()=>controller.zoom(.8);
$('toggle-grid').onchange=e=>{ renderer.showGrid=e.target.checked; controller.render(); };
$('toggle-snap').onchange=e=>{ controller.snapEnabled=e.target.checked; };

function loadObjects(data) {
  validateScene(data);
  controller.replace(data,data.length-1);
  controller.setTool('select');
  renderer.fit(data);
  controller.render();
  $('files').close();
}
function sample() {
  const a=point(-75,0), b=point(75,0), c=point(0,75*Math.sqrt(3));
  loadObjects([
    {type:'circle',center:a,radius:150},{type:'circle',center:b,radius:150},
    ...[a,b,c].map((p,i)=>({type:'point',p,label:'ABC'[i]})),
    ...[[a,b],[a,c],[b,c]].map(([a,b])=>({type:'segment',a,b})),
  ]);
}
$('sample').onclick=sample;
$('file').onclick=()=>{
  $('feedback').textContent='';
  $('json-output').value=JSON.stringify(controller.objects,null,2);
  $('files').showModal();
};
$('close').onclick=()=>$('files').close();
$('load').onclick=()=>$('upload').click();
$('upload').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if (!file) return;
  try { loadObjects(JSON.parse(await file.text())); }
  catch (err) { $('feedback').textContent='読込できません。'+err.message; }
};
$('apply').onclick=()=>{
  try { loadObjects(JSON.parse($('json-output').value)); }
  catch (err) { $('feedback').textContent='入力内容を確認してください。'+err.message; }
};
$('copy-json').onclick=async()=>{
  try { await navigator.clipboard.writeText($('json-output').value); $('feedback').textContent='コピーしました。'; }
  catch { $('json-output').select(); $('feedback').textContent='選択した内容をコピーしてください。'; }
};
function download(text,mime,name) {
  const a=document.createElement('a');
  a.download=name;
  a.href=URL.createObjectURL(new Blob([text],{type:mime}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('save').onclick=()=>download(JSON.stringify(controller.objects,null,2),'application/json','geometry.json');
$('svg').onclick=()=>download(renderer.svg(controller.objects),'image/svg+xml','geometry.svg');
const observer=new ResizeObserver(()=>{ renderer.resize(); controller.render(); });
observer.observe(canvas);
renderer.resize();
if (new URLSearchParams(location.search).get('sample')==='triangle') sample();
else controller.render();
