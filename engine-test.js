/* 引擎自检：直接抽取页面里的 engine 脚本，在 Node 里跑四个电路并与解析解对比 */
const fs=require('fs');
const html=fs.readFileSync(__dirname+'/circuit-sim.html','utf8');
const m=html.match(/<script id="engine">([\s\S]*?)<\/script>/);
if(!m) throw new Error('找不到 engine 脚本');
const src=m[1].replace("'use strict';","")+'\nmodule.exports={buildNet,simulate,compR,setByR};';
const mod={exports:{}};
new Function('module','exports',src)(mod,mod.exports);
const {buildNet,simulate,compR,setByR}=mod.exports;

let pass=0,fail=0;
function ok(name,cond,extra){ if(cond){pass++;console.log('  ✔ '+name+(extra?'  '+extra:''));} else {fail++;console.log('  ✘ '+name+(extra?'  '+extra:''));} }
function near(a,b,tol){ return Math.abs(a-b)<=tol; }

/* 与页面 loadPreset 相同的搭法 */
let id=1;
function mk(comps,wires,points){ return {comps,wires,points}; }
function C(type,props){ return Object.assign({id:id++,type:type},props); }
function P(){ return {id:id++,x:0,y:0}; }
function W(a,b){ return {id:id++,a:a,b:b}; }
const T=(c,i)=>({t:'term',c:c.id,i:i}), PT=p=>({t:'pt',p:p.id});

function series(){
  const E=C('source',{V:6}), RP=C('rheostat',{Rmax:100,k:0.5}), R=C('resistor',{R:10});
  const p1=P(),p2=P();
  return mk([E,RP,R],[W(T(E,0),PT(p1)),W(PT(p1),T(RP,0)),W(T(RP,1),PT(p2)),W(PT(p2),T(R,0)),W(T(R,1),T(E,1))],[p1,p2]);
}
function divider(){
  const E=C('source',{V:6}), RP=C('pot',{Rmax:100,k:0.5}), L=C('lamp',{R:50});
  const p1=P(),p2=P(),p3=P(),p4=P(),p5=P();
  return mk([E,RP,L],[W(T(E,0),PT(p1)),W(PT(p1),T(RP,0)),W(T(RP,2),PT(p2)),W(PT(p2),PT(p3)),W(PT(p3),T(E,1)),
    W(T(RP,1),PT(p4)),W(PT(p4),T(L,0)),W(T(L,1),PT(p5)),W(PT(p5),PT(p2))],[p1,p2,p3,p4,p5]);
}
function npnSwitch(closed,k){
  const E=C('source',{V:6}), L=C('lamp',{R:10}), Q=C('npn',{beta:100}), SW=C('switch',{closed:closed}), RP=C('rheostat',{Rmax:10000,k:k});
  const p1=P(),p2=P(),p3=P(),p4=P(),p5=P(),p6=P();
  return mk([E,L,Q,SW,RP],[W(T(E,0),PT(p1)),W(PT(p1),PT(p5)),W(PT(p5),T(L,0)),W(T(L,1),PT(p2)),W(PT(p2),T(Q,0)),
    W(T(Q,2),PT(p3)),W(PT(p3),PT(p4)),W(PT(p4),T(E,1)),W(PT(p5),T(SW,0)),W(T(SW,1),PT(p6)),W(PT(p6),T(RP,0)),W(T(RP,1),T(Q,1))],[p1,p2,p3,p4,p5,p6]);
}
function rc(closed){
  const E=C('source',{V:6}), SW=C('switch',{closed:closed}), R=C('resistor',{R:100}), Cc=C('cap',{C:1000});
  const p1=P(),p2=P(),p3=P(),p4=P();
  return mk([E,SW,R,Cc],[W(T(E,0),PT(p1)),W(PT(p1),T(SW,0)),W(T(SW,1),T(R,0)),W(T(R,1),PT(p2)),W(PT(p2),T(Cc,0)),
    W(T(Cc,1),PT(p3)),W(PT(p3),PT(p4)),W(PT(p4),T(E,1))],[p1,p2,p3,p4]);
}
function solve(ck,opt){ const net=buildNet(ck.comps,ck.wires,ck.points); if(net.error) throw new Error(net.error);
  const res=simulate(net,opt||{steady:true}); return {net,res}; }

console.log('① 串联电路 6V / 50Ω / 10Ω');
{ const ck=series(); const {net,res}=solve(ck);
  ok('收敛',res.ok,'迭代 '+res.iters+' 次');
  const wireI=[...net.wireEls.values()].map(x=>Math.abs(x.I));
  ok('各段导线电流 = 0.100 A',wireI.every(v=>near(v,0.1,1e-4)),wireI.map(v=>v.toFixed(4)).join(' / '));
  const mid=net.refNode(T(ck.comps[1],1));
  ok('中间节点电位 = 1.00 V',near(res.vn[mid],1.0,2e-3),'实际 '+res.vn[mid].toFixed(4)+' V');
  ok('电源正极 = 6.00 V',near(Math.max(...res.vn),6,1e-6));
  ok('接地点 = 0 V',res.vn[net.ground]===0);
}

console.log('② 电位器分压 6V / 100Ω(k=0.5) + 灯泡 50Ω');
{ const ck=divider(); const {net,res}=solve(ck);
  ok('收敛',res.ok,'迭代 '+res.iters+' 次');
  const w=net.refNode(T(ck.comps[1],1));
  ok('滑片电位 = 2.00 V',near(res.vn[w],2.0,3e-3),'实际 '+res.vn[w].toFixed(4)+' V');
  ok('干路电流 = 0.080 A',near(Math.abs(net.paths.find(p=>p.comp===ck.comps[0].id).el.I),0.08,5e-4));
}

console.log('③ 三极管开关电路');
{ const ck=npnSwitch(true,0.2); const {net,res}=solve(ck);
  ok('收敛',res.ok,'迭代 '+res.iters+' 次');
  const q=net.paths.find(p=>p.comp===ck.comps[2].id).el;
  ok('R=2kΩ 时处于放大区',q.region==='放大','Vbe='+q.Vbe.toFixed(3)+' Vce='+q.Vce.toFixed(3)+' Ib='+(q.Ib*1e3).toFixed(3)+'mA Ic='+(q.Ic*1e3).toFixed(2)+'mA');
  ok('Ic ≈ β·Ib',near(q.Ic,100*q.Ib,q.Ic*0.02));
  const ck2=npnSwitch(true,0.01); const r2=solve(ck2); const q2=r2.net.paths.find(p=>p.comp===ck2.comps[2].id).el;
  ok('R=100Ω 时饱和',q2.region==='饱和','Vce='+q2.Vce.toFixed(3)+' V, Ic='+(q2.Ic*1e3).toFixed(1)+'mA');
  const ck3=npnSwitch(false,0.2); const r3=solve(ck3); const q3=r3.net.paths.find(p=>p.comp===ck3.comps[2].id).el;
  ok('断开开关时截止',q3.region==='截止'&&Math.abs(q3.Ic)<1e-6,'Ic='+q3.Ic.toExponential(2)+' A');
  ok('截止时灯泡无电流',Math.abs(r3.net.paths.find(p=>p.comp===ck3.comps[1].id).el.I)<1e-6);
}

console.log('④ RC 充电 6V / 100Ω / 1000μF');
{ const ck=rc(true); const net=buildNet(ck.comps,ck.wires,ck.points);
  let vn=null,init=null,t=0; const h=0.0025;
  const capN1=net.refNode(T(ck.comps[3],0)), capN2=net.refNode(T(ck.comps[3],1));
  let res;
  for(let i=0;i<40;i++){ res=simulate(net,{steady:false,dt:h,prev:vn,init:init}); vn=res.vn; init=res.v; t+=h; }
  const u=vn[capN1]-vn[capN2];
  ok('t=0.1s(=τ) 时电容电压 ≈ 3.79 V',near(u,6*(1-Math.exp(-1)),0.06),'实际 '+u.toFixed(3)+' V');
  ok('t=0.1s 时充电电流 ≈ 22.1 mA',near(Math.abs(net.paths.find(p=>p.comp===ck.comps[3].id).el.I),0.06*Math.exp(-1),2e-3));
  for(let i=0;i<2000;i++){ res=simulate(net,{steady:false,dt:h,prev:vn,init:init}); vn=res.vn; init=res.v; t+=h; }
  ok('t=5.1s 时已充满 ≈ 6 V',near(vn[capN1]-vn[capN2],6,1e-3),'实际 '+(vn[capN1]-vn[capN2]).toFixed(4)+' V');
  const st=solve(ck);
  ok('稳态解：电容两端 6 V 且电流为 0',near(st.res.vn[capN1]-st.res.vn[capN2],6,1e-6)&&Math.abs(st.net.paths.find(p=>p.comp===ck.comps[3].id).el.I)<1e-12);
  const ckOpen=rc(false); const st2=solve(ckOpen);
  ok('开关断开：回路电流为 0',Math.abs(st2.net.paths.find(p=>p.comp===ckOpen.comps[2].id).el.I)<1e-9);
}

console.log('⑤ 异常电路');
{ const E=C('source',{V:6}); const R=C('resistor',{R:10});
  const ck=mk([E,R],[W(T(E,0),T(R,0)),W(T(R,1),T(E,1))],[]);
  const net=buildNet(ck.comps,ck.wires,ck.points); const res=simulate(net,{steady:true});
  ok('电源被 10Ω 直接短接也能算出大电流',res.ok&&Math.abs(net.paths.find(p=>p.comp===E.id).el.I)>0.5,'I='+(net.paths.find(p=>p.comp===E.id).el.I).toFixed(2)+' A');
  const net2=buildNet([C('resistor',{R:10})],[],[]);
  ok('没有电源时给出提示',!!net2.error,net2.error);
}

console.log('⑥ 新增元件');
{ /* 光敏电阻 */
  const E=C('source',{V:6}), RG=C('ldr',{Rdark:2000,Rlight:200,light:100}), R=C('resistor',{R:10});
  const ck=mk([E,RG,R],[W(T(E,0),T(RG,0)),W(T(RG,1),T(R,0)),W(T(R,1),T(E,1))],[]);
  let r=solve(ck); let I=Math.abs(r.net.paths.find(p=>p.comp===RG.id).el.I);
  ok('光敏电阻：强光 R=200Ω，电流 28.57mA',near(I,6/210,2e-4),'I='+(I*1e3).toFixed(2)+'mA');
  RG.light=0; r=solve(ck); I=Math.abs(r.net.paths.find(p=>p.comp===RG.id).el.I);
  ok('光敏电阻：暗光 R=2kΩ，电流 2.99mA',near(I,6/2010,5e-5),'I='+(I*1e3).toFixed(3)+'mA');
  ok('compR(光照50%) = 632Ω（几何平均）',near(compR(Object.assign({},RG,{light:50})),Math.sqrt(2000*200),1));
}
{ /* 热敏电阻 */
  const E=C('source',{V:6}), RT=C('ntc',{R25:1000,B:3950,T:25}), R=C('resistor',{R:10});
  const ck=mk([E,RT,R],[W(T(E,0),T(RT,0)),W(T(RT,1),T(R,0)),W(T(R,1),T(E,1))],[]);
  let r=solve(ck); let I=Math.abs(r.net.paths.find(p=>p.comp===RT.id).el.I);
  ok('热敏电阻 25℃：R=1kΩ，电流 5.94mA',near(I,6/1010,5e-5),'I='+(I*1e3).toFixed(3)+'mA');
  const R100=1000*Math.exp(3950*(1/373.15-1/298.15));
  RT.T=100; r=solve(ck); I=Math.abs(r.net.paths.find(p=>p.comp===RT.id).el.I);
  ok('热敏电阻 100℃：阻值降到约 70Ω，电流增大',near(I,6/(R100+10),5e-5),'R='+R100.toFixed(1)+'Ω I='+(I*1e3).toFixed(2)+'mA');
  const cp=Object.assign({},RT); setByR(cp,R100);
  ok('setByR 由阻值反推温度 = 100℃',near(cp.T,100,0.5),'T='+cp.T.toFixed(2)+'℃');
}
{ /* 二极管 */
  const E=C('source',{V:5}), R=C('resistor',{R:100}), D=C('diode',{});
  const ck=mk([E,R,D],[W(T(E,0),T(R,0)),W(T(R,1),T(D,0)),W(T(D,1),T(E,1))],[]);
  const r=solve(ck), d=r.net.paths.find(p=>p.comp===D.id).el, ud=r.res.vn[d.n1]-r.res.vn[d.n2];
  ok('二极管正向导通：压降约 0.7V，电流约 43mA',d.I>0.035&&d.I<0.05&&ud>0.6&&ud<0.8,'Ud='+ud.toFixed(3)+'V I='+(d.I*1e3).toFixed(1)+'mA');
  const ck2=mk([E,R,D],[W(T(E,0),T(R,0)),W(T(R,1),T(D,1)),W(T(D,0),T(E,1))],[]);
  const r2=solve(ck2), d2=r2.net.paths.find(p=>p.comp===D.id).el;
  ok('二极管反接：截止，电流≈0',Math.abs(d2.I)<1e-9,'I='+d2.I.toExponential(2)+' A');
}
{ /* 发光二极管 */
  const E=C('source',{V:5}), R=C('resistor',{R:100}), D=C('led',{});
  const ck=mk([E,R,D],[W(T(E,0),T(R,0)),W(T(R,1),T(D,0)),W(T(D,1),T(E,1))],[]);
  const r=solve(ck), d=r.net.paths.find(p=>p.comp===D.id).el, ud=r.res.vn[d.n1]-r.res.vn[d.n2];
  ok('LED 正向压降约 1.9V',ud>1.7&&ud<2.1&&d.I>0.02,'Ud='+ud.toFixed(3)+'V I='+(d.I*1e3).toFixed(1)+'mA');
}
{ /* 继电器 */
  const E=C('source',{V:5}), K=C('relay',{Rcoil:100,Ith:30}), L=C('lamp',{R:10});
  const ck=mk([E,K,L],[W(T(E,0),T(K,0)),W(T(K,1),T(E,1)),W(T(E,0),T(L,0)),W(T(L,1),T(K,2)),W(T(K,3),T(E,1))],[]);
  const r=solve(ck), k=r.net.paths.find(p=>p.comp===K.id).el;
  ok('继电器：线圈 50mA 超过吸合电流 → 吸合，灯泡点亮',k.state===true&&Math.abs(r.net.paths.find(p=>p.comp===L.id).el.I)>0.3,'线圈 '+(k.Icoil*1e3).toFixed(1)+'mA');
  const ck2=mk([E,K,L],[W(T(E,0),T(K,0)),W(T(E,0),T(L,0)),W(T(L,1),T(K,2)),W(T(K,3),T(E,1))],[]);
  const r2=solve(ck2), k2=r2.net.paths.find(p=>p.comp===K.id).el;
  ok('继电器：线圈未通电 → 释放，灯泡不亮',k2.state===false&&Math.abs(r2.net.paths.find(p=>p.comp===L.id).el.I)<1e-6,
     '线圈 '+(k2.Icoil*1e3).toFixed(4)+'mA 灯电流 '+r2.net.paths.find(p=>p.comp===L.id).el.I.toExponential(1)+' A（触点断开时的漏电流）');
}
{ /* 电压表 / 电流表 */
  const E=C('source',{V:6}), R=C('resistor',{R:100}), PV=C('voltmeter',{}), PA=C('ammeter',{});
  const ck=mk([E,R,PV,PA],[W(T(E,0),T(PA,0)),W(T(PA,1),T(R,0)),W(T(R,1),T(E,1)),W(T(R,0),T(PV,0)),W(T(PV,1),T(R,1))],[]);
  const r=solve(ck), pv=r.net.paths.find(p=>p.comp===PV.id).el, pa=r.net.paths.find(p=>p.comp===PA.id).el;
  ok('电流表读数 = 回路电流 60mA',near(Math.abs(pa.I),0.06,1e-4),'I='+(pa.I*1e3).toFixed(2)+'mA');
  ok('电压表读数 = 电阻两端 6V 且几乎不分流',near(Math.abs(r.res.vn[pv.n1]-r.res.vn[pv.n2]),6,1e-3)&&Math.abs(pv.I)<1e-8,
     'U='+(r.res.vn[pv.n1]-r.res.vn[pv.n2]).toFixed(3)+'V 表内电流 '+pv.I.toExponential(1)+' A');
}
{ /* VCC / GND */
  const V=C('vcc',{V:5}), G=C('gnd',{}), G2=C('gnd',{}), R1=C('resistor',{R:1000}), R2=C('resistor',{R:1000});
  const ck=mk([V,G,G2,R1,R2],[W(T(V,0),T(R1,0)),W(T(R1,1),T(G,0)),W(T(V,0),T(R2,0)),W(T(R2,1),T(G2,0))],[]);
  const r=solve(ck);
  ok('VCC+GND 供电：两路都是 5V / 5mA',near(r.res.vn[r.net.refNode(T(R1,0))],5,1e-4)&&near(r.res.vn[r.net.refNode(T(R2,0))],5,1e-4)
     &&near(Math.abs(r.net.paths.find(p=>p.comp===R1.id).el.I),0.005,1e-5),'U='+r.res.vn[r.net.refNode(T(R1,0))].toFixed(4)+'V I='+(r.net.paths.find(p=>p.comp===R1.id).el.I*1e3).toFixed(3)+'mA');
  ok('两个 GND 符号是同一个参考点',r.res.vn[r.net.refNode(T(G,0))]===0&&r.res.vn[r.net.refNode(T(G2,0))]===0);
  ok('只有电阻没有电源时给出提示',!!buildNet([R1],[],[]).error);
}
{ /* PNP */
  const V=C('vcc',{V:5}), G=C('gnd',{}), Q=C('pnp',{beta:100}), RB=C('resistor',{R:47000}), L=C('lamp',{R:100});
  const ck=mk([V,G,Q,RB,L],[W(T(V,0),T(Q,0)),W(T(Q,1),T(RB,0)),W(T(RB,1),T(G,0)),W(T(Q,2),T(L,0)),W(T(L,1),T(G,0))],[]);
  const r=solve(ck), q=r.net.paths.find(p=>p.comp===Q.id).el;
  ok('PNP：发射极接电源 → 导通并处于放大区',q.region==='放大'&&Math.abs(q.Ic)>0.005,'Ic='+(q.Ic*1e3).toFixed(2)+'mA（负号=流出集电极）Ube='+q.Vbe.toFixed(3)+'V Uce='+q.Vce.toFixed(2)+'V');
  ok('PNP：|Ic| ≈ β·|Ib|',near(Math.abs(q.Ic),100*Math.abs(q.Ib),Math.abs(q.Ic)*0.03),'Ib='+(q.Ib*1e6).toFixed(1)+'μA');
}

console.log('\n通过 '+pass+' 项，失败 '+fail+' 项');
process.exit(fail?1:0);
