export const EPSILON = 1e-9;

export function point(x, y) {
  return { x: Number(x), y: Number(y) };
}

export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function midpoint(a, b) {
  return point((a.x + b.x) / 2, (a.y + b.y) / 2);
}

export function vector(a, b) {
  return point(b.x - a.x, b.y - a.y);
}

export function dot(u, v) {
  return u.x * v.x + u.y * v.y;
}

export function cross(u, v) {
  return u.x * v.y - u.y * v.x;
}

export function normalize(v) {
  const length = Math.hypot(v.x, v.y);
  if (length < EPSILON) return point(0, 0);
  return point(v.x / length, v.y / length);
}

export function projectPointToLine(p, a, b) {
  const ab = vector(a, b);
  const denominator = dot(ab, ab);
  if (denominator < EPSILON) return point(a.x, a.y);
  const t = dot(vector(a, p), ab) / denominator;
  return point(a.x + ab.x * t, a.y + ab.y * t);
}

export function lineIntersection(a, b, c, d) {
  const r = vector(a, b);
  const s = vector(c, d);
  const denominator = cross(r, s);
  if (Math.abs(denominator) < EPSILON) return null;
  const t = cross(vector(a, c), s) / denominator;
  return point(a.x + t * r.x, a.y + t * r.y);
}

export function circleCenterRadius(center, edge) {
  return { center, radius: distance(center, edge) };
}

export function snapPoint(p, gridSize) {
  if (!gridSize || gridSize <= 0) return point(p.x, p.y);
  return point(
    Math.round(p.x / gridSize) * gridSize,
    Math.round(p.y / gridSize) * gridSize,
  );
}

export const toolNames = Object.freeze({
  select:'選択', point:'点', segment:'線分', line:'直線', ray:'半直線', circle:'円', pan:'移動',
});
export const isStraight = obj => ['segment','ray','line'].includes(obj.type);
export const format = n => String(Number(n.toFixed(3)));
export const coord = p => '(' + format(p.x) + ', ' + format(p.y) + ')';
const at = (a,v,t) => point(a.x + v.x*t, a.y + v.y*t);
function domain(obj) {
  return [obj.type==='line' ? -Infinity : 0, obj.type==='segment' ? 1 : Infinity];
}
function contains(obj,t) {
  const [a,b]=domain(obj);
  return t>=a-EPSILON && t<=b+EPSILON;
}

// Clip a parametric line against both screen intervals, even if its origin
// is far outside the view. Used by the canvas and the vector export.
export function clipStraight(obj,width,height) {
  const v=vector(obj.a,obj.b);
  if (Math.hypot(v.x,v.y)<EPSILON) return null;
  let [lo,hi]=domain(obj);
  for (const [axis,limit] of [['x',width],['y',height]]) {
    const origin=obj.a[axis], step=v[axis];
    if (step===0) {
      if (origin<0 || origin>limit) return null;
    } else {
      const t0=-origin/step, t1=(limit-origin)/step;
      lo=Math.max(lo,Math.min(t0,t1));
      hi=Math.min(hi,Math.max(t0,t1));
    }
  }
  return lo>hi ? null : [at(obj.a,v,lo),at(obj.a,v,hi)];
}

export function intersections(first,second) {
  if (isStraight(first) && isStraight(second)) {
    const r=vector(first.a,first.b), s=vector(second.a,second.b);
    const den=cross(r,s);
    if (Math.abs(den)<EPSILON) return [];
    const offset=vector(first.a,second.a);
    const t=cross(offset,s)/den, u=cross(offset,r)/den;
    return contains(first,t) && contains(second,u) ? [at(first.a,r,t)] : [];
  }
  if (second.type!=='circle') {
    return first.type==='circle' && isStraight(second) ? intersections(second,first) : [];
  }
  if (isStraight(first)) {
    const delta=vector(first.a,first.b);
    const len=distance(first.a,first.b);
    const dir=normalize(delta);
    const offset=vector(first.a,second.center);
    const along=dot(dir,offset), side=Math.abs(cross(dir,offset));
    if (side>second.radius+EPSILON || len<EPSILON) return [];
    const h=Math.sqrt(Math.max(0,(second.radius-side)*(second.radius+side)));
    const positions=h<EPSILON ? [along] : [along-h,along+h];
    return positions.filter(d=>contains(first,d/len)).map(d=>at(first.a,dir,d));
  }
  if (first.type!=='circle') return [];
  const d=distance(first.center,second.center), r=first.radius, s=second.radius;
  if (d<EPSILON || d>r+s+EPSILON || d<Math.abs(r-s)-EPSILON) return [];
  const dir=normalize(vector(first.center,second.center));
  const x=(d*d+(r-s)*(r+s))/(2*d);
  const center=at(first.center,dir,x);
  const h=Math.sqrt(Math.max(0,(r-x)*(r+x)));
  const normal=point(-dir.y,dir.x);
  return h<EPSILON ? [center] : [at(center,normal,h),at(center,normal,-h)];
}

export function handles(obj) {
  if (obj.type==='point') return [obj.p];
  if (obj.type==='circle') return [obj.center,point(obj.center.x+obj.radius,obj.center.y)];
  return [obj.a,obj.b];
}

export function hitDistance(obj,p) {
  if (obj.type==='point') return distance(obj.p,p);
  if (obj.type==='circle') return Math.abs(distance(obj.center,p)-obj.radius);
  const [lo,hi]=domain(obj), v=vector(obj.a,obj.b);
  const t=dot(vector(obj.a,p),v)/dot(v,v);
  return distance(p,at(obj.a,v,Math.min(hi,Math.max(lo,t))));
}

export function validateScene(objects) {
  const validNumber=v=>Number.isFinite(v) && Math.abs(v)<=1e8;
  const validPoint=p=>p && validNumber(p.x) && validNumber(p.y);
  if (!Array.isArray(objects) || objects.length>3000) throw Error('図形の配列を3000個以内で指定してください。');
  objects.forEach((obj,i)=>{
    const valid=obj && (obj.type==='point' ? validPoint(obj.p) &&
      (obj.label===undefined || typeof obj.label==='string') :
      obj.type==='circle' ? validPoint(obj.center) && validNumber(obj.radius) && obj.radius>EPSILON :
      isStraight(obj) && validPoint(obj.a) && validPoint(obj.b) && distance(obj.a,obj.b)>EPSILON);
    if (!valid) throw Error((i+1)+'番目の種類、座標、半径を確認してください。');
  });
  return objects;
}

export function measure(obj) {
  if (obj.type==='point') return coord(obj.p);
  if (obj.type==='circle') return '中心 '+coord(obj.center)+'　半径 '+format(obj.radius)+
    '　面積 '+format(Math.PI*obj.radius**2);
  const v=vector(obj.a,obj.b);
  const angle=format(Math.atan2(v.y,v.x)*180/Math.PI);
  return (obj.type==='segment' ? '長さ '+format(distance(obj.a,obj.b))+'　' : '')+'方向 '+angle+'°';
}
