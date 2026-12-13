import test from 'node:test';
import assert from 'node:assert/strict';
import { point, intersections, clipStraight, validateScene, hitDistance } from '../src/geometry.js';

const circle=(x,y,radius)=>({type:'circle',center:point(x,y),radius});
const line=(a,b,type='line')=>({type,a,b});
const axis=line(point(0,0),point(1,0));
test('直線の交点を線分・半直線の範囲で絞る',()=>{
  const vertical=line(point(-3,-1),point(-3,1));
  assert.deepEqual(intersections(axis,vertical),[point(-3,0)]);
  for (const type of ['segment','ray']) assert.deepEqual(intersections({...axis,type},vertical),[]);
  assert.deepEqual(intersections(axis,axis),[]);
  assert.equal(hitDistance({...axis,type:'segment'},point(4,4)),5);
});
test('円と線分の接点と両端、円の背後から離れる半直線',()=>{
  const c=circle(0,0,5);
  assert.deepEqual(intersections(c,line(point(-5,0),point(5,0),'segment')),[point(-5,0),point(5,0)]);
  assert.deepEqual(intersections(c,line(point(-5,5),point(1,5))),[point(0,5)]);
  assert.deepEqual(intersections(c,line(point(6,0),point(7,0),'ray')),[]);
});
test('円の外接、内接、2交点、同心円、内包',()=>{
  const c=circle(0,0,5);
  assert.deepEqual(intersections(c,circle(10,0,5)),[point(5,0)]);
  assert.deepEqual(intersections(c,circle(3,0,2)),[point(5,0)]);
  assert.deepEqual(intersections(c,circle(6,0,5)),[point(3,4),point(3,-4)]);
  assert.deepEqual(intersections(c,c),[]);
  assert.deepEqual(intersections(c,circle(1,0,1)),[]);
});
test('原点から遠い直線も画面端まで描き、逆向きの半直線は除く',()=>{
  const far=line(point(10000,20),point(10001,20));
  assert.deepEqual(clipStraight(far,100,50),[point(0,20),point(100,20)]);
  assert.equal(clipStraight({...far,type:'ray'},100,50),null);
  assert.equal(clipStraight(line(point(-1,0),point(-1,10)),100,50),null);
});
test('以前の形式の図形を保持し、不正値は反映しない',()=>{
  const sample=[{type:'point',p:point(0,0)},axis,circle(0,0,2)];
  assert.deepEqual(validateScene(sample),sample);
  for(const o of [null,circle(0,0,-5),line(point(0,0),point(0,0)),{type:'point',p:point(3,Infinity)}]) {
    assert.throws(()=>validateScene([o]));
  }
});
