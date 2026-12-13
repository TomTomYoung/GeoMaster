import { clipStraight, handles } from './geometry.js';
const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.gridSize = 25;
    this.showGrid = true;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    this.canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.width = rect.width;
    this.height = rect.height;
  }

  worldToScreen(p) {
    return {
      x: this.width / 2 + (p.x - this.camera.x) * this.camera.zoom,
      y: this.height / 2 - (p.y - this.camera.y) * this.camera.zoom,
    };
  }

  screenToWorld(p) {
    return {
      x: (p.x - this.width / 2) / this.camera.zoom + this.camera.x,
      y: -(p.y - this.height / 2) / this.camera.zoom + this.camera.y,
    };
  }

  clear() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.fillStyle = '#f8fafc';
    this.ctx.fillRect(0, 0, this.width, this.height);
    if (this.showGrid) this.drawGrid();
    this.drawAxes();
  }

  drawGrid() {
    const ctx = this.ctx;
    let step = this.gridSize * this.camera.zoom;
    while (step < 9) step *= 5;
    const origin = this.worldToScreen({ x: 0, y: 0 });
    ctx.save();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ((origin.x % step) + step) % step; x <= this.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = ((origin.y % step) + step) % step; y <= this.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawAxes() {
    const ctx = this.ctx;
    const origin = this.worldToScreen({ x: 0, y: 0 });
    ctx.save();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, origin.y);
    ctx.lineTo(this.width, origin.y);
    ctx.moveTo(origin.x, 0);
    ctx.lineTo(origin.x, this.height);
    ctx.stroke();
    ctx.restore();
  }


  displayObject(obj) {
    const toScreen=p=>this.worldToScreen(p);
    if (obj.type==='point') return {center:toScreen(obj.p),label:obj.label,r:4.2};
    if (obj.type==='circle') return {center:toScreen(obj.center),r:obj.radius*this.camera.zoom};
    return {ends:clipStraight({...obj,a:toScreen(obj.a),b:toScreen(obj.b)},this.width,this.height)};
  }

  drawScene(objects,preview,selected=-1,anchor=null) {
    this.clear();
    objects.forEach((obj,i)=>this.drawObject(obj,i===selected?'#cf4c21':'#195f81'));
    if (preview) this.drawObject(preview,'#047a6b',true);
    const points=anchor ? [anchor] : objects[selected] ? handles(objects[selected]) : [];
    for (const p of points) {
      const {x,y}=this.worldToScreen(p);
      const ctx=this.ctx;
      ctx.beginPath();
      ctx.arc(x,y,6,0,TAU);
      ctx.strokeStyle='#ce4817';
      ctx.lineWidth=2;
      ctx.fillStyle='#fffaf5';
      ctx.fill();
      ctx.stroke();
    }
  }

  drawObject(obj,color,preview=false) {
    const ctx=this.ctx, shape=this.displayObject(obj);
    ctx.save();
    ctx.strokeStyle=ctx.fillStyle=color;
    ctx.lineWidth=2;
    if (preview) ctx.setLineDash([5,5]);
    ctx.beginPath();
    if (shape.center) {
      const {x,y}=shape.center;
      ctx.arc(x,y,shape.r,0,TAU);
      if (obj.type==='point') ctx.fill();
      if (shape.label) {
        ctx.font='bold 13px system-ui';
        ctx.fillText(shape.label,x+9,y-9);
      }
    } else if (shape.ends) {
      const [a,b]=shape.ends;
      ctx.moveTo(a.x,a.y);
      ctx.lineTo(b.x,b.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  fit(objects) {
    if (!objects.length) { this.camera={x:0,y:0,zoom:1}; return; }
    const points=objects.flatMap(obj=>{
      if (obj.type!=='circle') return handles(obj);
      const {x,y}=obj.center,r=obj.radius;
      return [{x:x-r,y:y-r},{x:x+r,y:y+r}];
    });
    const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
    const left=Math.min(...xs), right=Math.max(...xs), low=Math.min(...ys), high=Math.max(...ys);
    this.camera={x:(left+right)/2,y:(low+high)/2,
      zoom:Math.min(4,.78*this.width/Math.max(1,right-left),.78*this.height/Math.max(1,high-low))};
  }

  svg(objects) {
    const ns='http://www.w3.org/2000/svg';
    const root=document.createElementNS(ns,'svg');
    root.setAttribute('viewBox',[0,0,this.width,this.height].join(' '));
    root.setAttribute('width',this.width);
    root.setAttribute('height',this.height);
    const add=(type,attrs)=>{
      const el=document.createElementNS(ns,type);
      for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
      root.append(el);
      return el;
    };
    const ink='#195f81';
    for (const obj of objects) {
      const {center,r,label,ends}=this.displayObject(obj);
      if (center) {
        add('circle',{cx:center.x,cy:center.y,r,stroke:ink,'stroke-width':2,fill:obj.type==='point'?ink:'none'});
        if (label) add('text',{x:center.x+9,y:center.y-9,fill:ink,'font-size':13}).textContent=label;
      } else if (ends) {
        const [a,b]=ends;
        add('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:ink,'stroke-width':2});
      }
    }
    return new XMLSerializer().serializeToString(root);
  }
}
