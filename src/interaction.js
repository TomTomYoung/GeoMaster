import { distance, point, vector, snapPoint, midpoint, handles, isStraight, hitDistance, intersections, validateScene, EPSILON } from './geometry.js';

export class InteractionController {
  constructor(canvas,renderer,onChange) {
    this.canvas=canvas;
    this.renderer=renderer;
    this.onChange=onChange;
    this.objects=[];
    this.tool='point';
    this.selected=-1;
    this.anchor=null;
    this.pointer=null;
    this.snapEnabled=true;
    this.past=[];
    this.future=[];
    this.pointers=new Map();
    this.bind();
  }

  bind() {
    const c=this.canvas;
    c.oncontextmenu=e=>e.preventDefault();
    c.onpointerdown=e=>this.pointerDown(e);
    c.onpointermove=e=>this.pointerMove(e);
    c.onpointerup=e=>this.pointerUp(e);
    c.onpointercancel=c.onlostpointercapture=e=>this.pointerUp(e,true);
    c.addEventListener('wheel',e=>{
      e.preventDefault();
      this.zoom(e.deltaY<0 ? 1.15 : 1/1.15,this.screen(e));
    },{passive:false});
    window.addEventListener('keydown',e=>{
      if (e.target.closest('input, select, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
      if (e.key==='Escape') this.cancel();
      if (e.key==='Delete') this.remove();
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase()==='z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); }
        if (e.key.toLowerCase()==='y') { e.preventDefault(); this.redo(); }
      }
    });
  }

  setTool(tool) {
    this.cancelGesture();
    this.tool=tool;
    this.anchor=null;
    this.pointer=null;
    this.message='';
    this.render();
  }
  cancelGesture() {
    if (this.drag?.before) this.objects=this.drag.before;
    this.drag=null;
    this.pointers.clear();
  }
  cancel() {
    this.cancelGesture();
    this.anchor=null;
    this.pointer=null;
    this.message='';
    this.render();
  }
  select(index) {
    this.selected=index;
    this.setTool('select');
  }
  screen(e) {
    const box=this.canvas.getBoundingClientRect();
    return point(e.clientX-box.left,e.clientY-box.top);
  }
  snap(p) { return this.snapEnabled?snapPoint(p,this.renderer.gridSize):p; }
  world(screen) {
    const p=this.renderer.screenToWorld(screen);
    if (!this.snapEnabled) return p;
    let best=10/this.renderer.camera.zoom, result=this.snap(p);
    for (const obj of this.objects) {
      const points=obj.type==='circle'?[obj.center]:handles(obj);
      for (const q of points) {
        const d=distance(p,q);
        if (d<best) { result=q; best=d; }
      }
    }
    return result;
  }
  zoom(factor,center=point(this.renderer.width/2,this.renderer.height/2),next=center) {
    const r=this.renderer, before=r.screenToWorld(center);
    r.camera.zoom=Math.min(32,Math.max(1e-7,r.camera.zoom*factor));
    const after=r.screenToWorld(next);
    r.camera.x+=before.x-after.x;
    r.camera.y+=before.y-after.y;
    this.render();
  }
  pointerDown(e) {
    const screen=this.screen(e);
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId,screen);
    if (this.pointers.size>1) {
      if (this.drag?.before) this.objects=this.drag.before;
      this.drag={kind:'pinch'};
      this.render();
      return;
    }
    this.message='';
    const start=this.renderer.screenToWorld(screen);
    this.drag={kind:'draw',screen,start};
    if (e.button===1 || e.button===2 || e.altKey || this.tool==='pan') {
      this.drag.kind='pan';
    } else if (this.tool==='select') {
      const tolerance=(e.pointerType==='touch'?18:10)/this.renderer.camera.zoom;
      const current=this.objects[this.selected];
      const handle=current ? handles(current).findIndex(q=>distance(start,q)<=tolerance) : -1;
      if (handle<0) {
        let nearest=tolerance;
        this.selected=-1;
        this.objects.forEach((obj,i)=>{
          const d=hitDistance(obj,start);
          if (d<=nearest) { this.selected=i; nearest=d; }
        });
      }
      if (this.selected!==-1) {
        this.drag={kind:'edit',start,screen,handle,before:this.objects.slice()};
      } else this.drag.kind='pan';
    }
    this.render();
  }
  pointerMove(e) {
    const screen=this.screen(e);
    if (!this.pointers.has(e.pointerId)) {
      if (!this.drag && e.pointerType==='mouse') {
        this.pointer=this.world(screen);
        this.render();
      }
      return;
    }
    const prev=this.pointers.get(e.pointerId);
    const oldPair=[...this.pointers.values()];
    this.pointers.set(e.pointerId,screen);
    const drag=this.drag;
    if (drag.kind==='pinch') {
      if (this.pointers.size!==2) return;
      const pair=[...this.pointers.values()];
      this.zoom(Math.max(4,distance(...pair))/Math.max(4,distance(...oldPair)),midpoint(...oldPair),midpoint(...pair));
      return;
    }
    if (drag.kind==='pan') { this.zoom(1,prev,screen); return; }
    this.pointer=this.world(screen);
    if (drag.kind==='edit' && (drag.moved || distance(drag.screen,screen)>2)) {
      drag.moved=true;
      const obj=drag.before[this.selected];
      const delta=this.snap(vector(drag.start,this.renderer.screenToWorld(screen)));
      const shift=q=>point(q.x+delta.x,q.y+delta.y);
      const next={...obj};
      if (obj.type==='point') next.p=shift(obj.p);
      else if (obj.type==='circle') {
        if (drag.handle===1) next.radius=distance(obj.center,this.snap(this.renderer.screenToWorld(screen)));
        else next.center=shift(obj.center);
        if (next.radius<=EPSILON) return;
      } else {
        next.a=drag.handle===0 ? this.snap(this.renderer.screenToWorld(screen)) : drag.handle===1 ? obj.a : shift(obj.a);
        next.b=drag.handle===1 ? this.snap(this.renderer.screenToWorld(screen)) : drag.handle===0 ? obj.b : shift(obj.b);
        if (distance(next.a,next.b)<=EPSILON) return;
      }
      this.objects[this.selected]=next;
    }
    this.render();
  }
  pointerUp(e,cancelled=false) {
    if (!this.pointers.delete(e.pointerId)) return;
    const drag=this.drag;
    if (this.pointers.size) return;
    this.drag=null;
    if (drag.kind==='edit') {
      const edited=this.objects;
      this.objects=drag.before;
      if (!cancelled) this.replace(edited,this.selected);
    }
    if (drag.kind==='draw' && !cancelled) this.place(this.world(this.screen(e)));
    this.render();
  }
  makeObject(a,b) {
    if (!a || !b || distance(a,b)<=EPSILON) return null;
    if (this.tool==='circle') return {type:'circle',center:a,radius:distance(a,b)};
    return {type:this.tool,a,b};
  }
  place(p) {
    if (this.tool==='point') return this.addPoints([p]);
    if (!this.anchor) { this.anchor=p; this.pointer=p; return; }
    const shape=this.makeObject(this.anchor,p);
    if (!shape) { this.message='最初の点と異なる位置を選んでください。'; return; }
    this.replace([...this.objects,shape],this.objects.length);
  }
  addPoints(points) {
    const used=new Set(this.objects.map(o=>o.label));
    let n=1;
    const next=this.objects.slice();
    for (const p of points) {
      if (next.some(o=>o.type==='point' && distance(o.p,p)<EPSILON)) continue;
      while (used.has('P'+n)) n++;
      next.push({type:'point',p,label:'P'+n++});
    }
    if (next.length===this.objects.length) {
      this.message=points.length?'その位置にはすでに点があります。':'交点がないか、1つに定まりません。';
      this.render();
    } else this.replace(next,next.length-1);
  }
  construct(action,other) {
    const obj=this.objects[this.selected];
    if (!obj) return;
    if (action==='midpoint' && isStraight(obj)) this.addPoints([midpoint(obj.a,obj.b)]);
    if (action==='cross' && this.objects[other]) this.addPoints(intersections(obj,this.objects[other]));
    if (['parallel','perpendicular'].includes(action) && isStraight(obj) && this.objects[other]?.type==='point') {
      const a=this.objects[other].p, d=vector(obj.a,obj.b);
      const b=action==='parallel'?point(a.x+d.x,a.y+d.y):point(a.x-d.y,a.y+d.x);
      this.replace([...this.objects,{type:'line',a,b}],this.objects.length);
    }
  }

  // Objects are replaced, never mutated in place. One pointer gesture is one edit.
  replace(next,selected=-1) {
    this.cancelGesture();
    try { validateScene(next); }
    catch (err) { this.message=err.message; this.render(); return; }
    if (JSON.stringify(next)!==JSON.stringify(this.objects)) {
      this.past.push({objects:this.objects,selected:this.selected});
      if (this.past.length>80) this.past.shift();
      this.future=[];
      this.objects=next;
    }
    this.selected=selected;
    this.cancel();
  }
  restore(from,to) {
    if (this.anchor || this.drag) return this.cancel();
    if (!from.length) return;
    to.push({objects:this.objects,selected:this.selected});
    const old=from.pop();
    this.objects=old.objects;
    this.selected=old.selected;
    this.cancel();
  }
  undo() { this.restore(this.past,this.future); }
  redo() { this.restore(this.future,this.past); }
  remove() {
    if (this.selected>=0) this.replace(this.objects.filter((_,i)=>i!==this.selected));
  }
  render() {
    const preview=this.makeObject(this.anchor,this.pointer);
    this.renderer.drawScene(this.objects,preview,this.selected,this.anchor);
    this.onChange(this);
  }
}
