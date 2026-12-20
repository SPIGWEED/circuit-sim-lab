/* 界面冒烟测试：用假的 DOM + Canvas 跑页面脚本，检查交互与渲染代码路径不报错 */
const fs=require('fs');
const html=fs.readFileSync(__dirname+'/circuit-sim.html','utf8');
const eng=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const ui=html.match(/<script id="ui">([\s\S]*?)<\/script>/)[1];

let pass=0,fail=0;
function ok(name,cond,extra){ if(cond){pass++;console.log('  ✔ '+name+(extra?'  '+extra:''));} else {fail++;console.log('  ✘ '+name+(extra?'  '+extra:''));} }

/* ---- 假 DOM ---- */
const calls=[];
const ctxStub=new Proxy({},{ get(t,k){
  if(k==='measureText') return ()=>({width:42});
  if(k==='createLinearGradient') return ()=>({addColorStop(){}});
  if(typeof t[k]!=='undefined') return t[k];
  return (...a)=>{ calls.push(k); };
}, set(t,k,v){ t[k]=v; return true; } });

function mkEl(id){
  const L={};
  return { id, style:{}, className:'', textContent:'', innerHTML:'', value:'0', checked:true, width:0, height:0,
    dataset:{}, classList:{toggle(){},add(){},remove(){},contains(){return false}},
    addEventListener(t,f){ (L[t]=L[t]||[]).push(f); }, appendChild(){}, querySelectorAll(){ return []; },
    getBoundingClientRect(){ return {left:0,top:0,width:900,height:520}; },
    getContext(){ return ctxStub; }, setPointerCapture(){}, focus(){}, _L:L };
}
const els={};
const getEl=id=> els[id]||(els[id]=mkEl(id));
const created={};
/* 假的 localStorage：模板库要用 */
const lsStore={};
const localStorage={ getItem:k=>(k in lsStore?lsStore[k]:null), setItem:(k,v)=>{ lsStore[k]=String(v); },
                     removeItem:k=>{ delete lsStore[k]; }, clear(){ for(const k in lsStore) delete lsStore[k]; } };
/* 记录 window 上的监听器（键盘快捷键要用） */
const winL={};
const sandbox={
  document:{ getElementById:getEl, querySelectorAll:()=>[],
             createElement:tag=>{ created[tag]=(created[tag]||0)+1; return mkEl('c_'+tag+created[tag]); },
             addEventListener(){} },
  window:{ addEventListener(t,fn){ (winL[t]=winL[t]||[]).push(fn); }, devicePixelRatio:1, localStorage },
  location:{ hash:'' },
  requestAnimationFrame:cb=>{ rafCb=cb; return 1; },
  console, Math, JSON, Date, Float64Array, Map, Set, Object, Array, Number, String, isFinite, parseFloat
};
let rafCb=null;
const src=eng.replace("'use strict';","")+'\n'+ui.replace("'use strict';","");
const fn=new Function('document','window','requestAnimationFrame','console','location',
  src+'\nreturn {S,api:{loadPreset,frame,stepSim,sweepChart,renderProp,markDirty,hitTest,toWorld,refPos,termPos,addComp,addWire,addPoint,setTool,rotateSel,mirrorSel,resizeSel,resizeTargets,compSize,undo,pushHist,currentLevel,currentHue,currentRGB,currentColor,wireCurrentColor,compById,bjtArrow,flowArrowPoints,drawFlowArrows,flowSpeed,flowArrowColor,FLOW_SPEED_MIN,FLOW_SPEED_MAX,FLOW_SPACING,FLOW_GAIN_MIN,FLOW_GAIN_MAX,COMP_SIZE_MIN,COMP_SIZE_MAX,COMP_SIZE_STEP,'
  +'labelList,layoutLabels,labelAt,labelsReset,rayRect,groupPos,setLabelScale,hideLabel,labelsShowAll,labelVisible,'
  +'LABEL_SCALE_MIN,LABEL_SCALE_MAX,LABEL_SCALE_STEP,LABEL_H,labelK,freeSpot,boxOf,redo,longPress,'
  +'aiParse,aiApply,aiAsk,aiExtractJson,aiNormalize,aiPromptText,aiCfgGet,aiCfgSave,b64uDecode,AI_SYSTEM_PROMPT,AI_CFG_KEY,COMP_DEFS,'
  +'fmtI,fmtR,fmtV,fmtP,dirText,circuitWarn,compMeas,buildNet,simulate,elecSig,applyStableNames,SHORT_CURRENT,RELAY_RELEASE_RATIO,CURRENT_MIN,'
  +'tplPack,tplParse,tplApply,tplFileName,tplExportText,tplStoreGet,tplStoreSet,tplSaveCurrent,tplImportText,renderTplList,'
  +'compBox,segRectHit,multiCount,multiHas,multiClear,boxSelect,multiDelete,nodeWires,nodeDeleteWires,nodeDeletePoint,'
  +'getTPLS:()=>TPLS,setTPLS:v=>{TPLS=v;}}};');
const {S,api}=fn(sandbox.document,sandbox.window,sandbox.requestAnimationFrame,sandbox.console,sandbox.location);
const iconCalls=calls.length;

let f=0;
function run(n,dt){ for(let i=0;i<(n||3);i++) api.frame(1000+(f+=(dt||16))); }

console.log('A. 启动与示例电路');
ok('页面脚本加载无异常',true);
ok('元件库生成 20 个带图标的按钮',created.canvas===20,'canvas '+created.canvas+' 个');
ok('图标确实执行了绘图指令',iconCalls>100,'绘图调用 '+iconCalls+' 次');
api.loadPreset('series'); run(4);
ok('① 串联：求解成功',!!S.res&&S.res.ok,'节点 '+S.net.nNodes+' 等电位组 '+S.net.nGroups);
ok('① 电流 0.1A',Math.abs([...S.net.wireEls.values()][0].I-0.1)<1e-3);
ok('① 打开后自动放大到合适比例',S.zoom>1.05,'缩放 '+(S.zoom*100).toFixed(0)+'%');
api.loadPreset('divider'); run(4);
ok('② 分压：求解成功',!!S.res&&S.res.ok);
api.loadPreset('switch'); run(4);
ok('③ 三极管：求解成功',!!S.res&&S.res.ok);
const npnC=S.comps.find(c=>c.type==='npn');
const q=S.net.paths.find(p=>p.comp===npnC.id).el;
ok('③ 开关闭合时处于放大区',q.region==='放大','Ic='+(q.Ic*1e3).toFixed(1)+'mA Vbe='+q.Vbe.toFixed(3)+' Vce='+q.Vce.toFixed(2));
const sw=S.comps.find(c=>c.type==='switch'); sw.closed=false; api.markDirty(); run(4);
const q3=S.net.paths.find(p=>p.comp===npnC.id).el;
ok('③ 断开开关时截止',q3.region==='截止'&&Math.abs(q3.Ic)<1e-6,'Ic='+q3.Ic.toExponential(2)+' A');
sw.closed=true; api.markDirty(); run(4);
ok('③ 重新闭合后回到放大区',S.net.paths.find(p=>p.comp===npnC.id).el.region==='放大');
api.loadPreset('rc'); run(10);
ok('④ RC：瞬态启动',S.transientActive&&!!S.res);
const capC=S.comps.find(c=>c.type==='cap');
const capV=()=>{ const e=S.net.paths.find(p=>p.comp===capC.id).el; return S.res.vn[e.n1]-S.res.vn[e.n2]; };
const v0=capV();
const sw2=S.comps.find(c=>c.type==='switch'); sw2.closed=true; api.markDirty(); run(30,16);
ok('④ 闭合开关后电容开始充电',capV()>v0+0.05,'U: '+v0.toFixed(2)+' → '+capV().toFixed(2)+' V');

console.log('B. 图表扫描');
api.loadPreset('series'); run(4); api.sweepChart();
ok('图表数据生成',!!S.chartData&&S.chartData.series.length===S.net.nGroups,'曲线 '+S.chartData.series.length+' 条');
const A=S.chartData.series.find(s=>Math.max(...s)>5);
ok('曲线覆盖整个阻值范围',A&&Math.abs(A[0]-6)<0.01&&Math.abs(A[A.length-1]-6)<0.01);
const mid=S.chartData.series.find(s=>Math.abs(s[40]-1)<0.05);
ok('中点(R=50Ω) 电位 1.00V',!!mid,mid?('实际 '+mid[40].toFixed(3)+' V'):'');

console.log('C. 交互：接线 / 探针 / 删除');
api.loadPreset('series'); run(3);
const cvEl=getEl('cv');
/* 事件用「世界坐标」给出，转换成屏幕坐标后派发 */
const downW=(wx,wy,btn,shift)=>cvEl._L.pointerdown[0]({button:btn||0,shiftKey:!!shift,clientX:wx*S.zoom+S.pan.x,clientY:wy*S.zoom+S.pan.y,pointerId:1});
const moveW=(wx,wy)=>cvEl._L.pointermove[0]({clientX:wx*S.zoom+S.pan.x,clientY:wy*S.zoom+S.pan.y,pointerId:1});
const E=S.comps.find(c=>c.type==='source');
const t0=api.termPos(E,0);
const nw0=S.wires.length, np0=S.points.length;
downW(t0.x,t0.y); moveW(300,300);
ok('点击引脚进入接线状态',!!S.wiring);
downW(300,300);
ok('点空白处生成连接点并继续走线',S.points.length===np0+1&&!!S.wiring,'连接点 '+S.points.length);
const R=S.comps.find(c=>c.type==='rheostat'); const t1=api.termPos(R,1);
downW(t1.x,t1.y);
ok('点另一个引脚完成连线',S.wires.length===nw0+2&&!S.wiring,'导线 '+S.wires.length+'（新增 2 根）');
run(3);
ok('新连线后仍能求解',!!S.res&&S.res.ok,'节点组 '+S.net.nGroups);
{ const src2=S.comps.find(c=>c.type==='source'); const ta=api.termPos(src2,0), tb=api.termPos(src2,1);
  S.wiring={ref:{t:'term',c:src2.id,i:0}}; downW(tb.x,tb.y); run(3);
  const i=S.res?Math.abs(S.net.paths.find(p=>p.comp===src2.id).el.I):-1;
  ok('电源被短接时仍给出结果',!!S.res&&S.res.ok,'短路电流 '+i.toFixed(0)+' A');
  S.sel=null; }
run(2);
api.setTool('probe');
downW(300,300);
ok('探针工具：点连接点 → 电位探针',S.probes.length===1&&!!S.probes[0].ref);
const w0=S.wires[0]; const a=api.refPos(w0.a), b=api.refPos(w0.b);
downW((a.x+b.x)/2,(a.y+b.y)/2);
ok('探针工具：点导线 → 电流探针',S.probes.length===2&&S.probes[1].wire===w0.id);
downW((a.x+b.x)/2,(a.y+b.y)/2);
ok('再点一次取消探针',S.probes.length===1);
api.setTool('select');
const delC=S.comps.find(c=>c.type==='resistor');
const lp=api.termPos(delC,0);
downW(lp.x,lp.y,2);
ok('右键引脚所在元件 → 删除元件',!S.comps.some(c=>c.id===delC.id));
run(3);
ok('删除后电路仍可求解或给出提示',!!S.res||!!S.err,S.err||('节点组 '+S.net.nGroups));

console.log('D. 旋转 / 撤销 / 导线电流显示');
api.loadPreset('series'); run(3);
{ const rp=S.comps.find(c=>c.type==='rheostat');
  const before=JSON.stringify(api.termPos(rp,0));
  S.sel={kind:'comp',id:rp.id}; api.rotateSel();
  const after=JSON.stringify(api.termPos(rp,0));
  ok('旋转 90° 后引脚位置改变',before!==after,before+' → '+after);
  run(3);
  ok('旋转后仍能求解',!!S.res&&S.res.ok);
  api.undo();
  ok('撤销后恢复原状',JSON.stringify(api.termPos(S.comps.find(c=>c.type==='rheostat'),0))===before);
  S.showI=true; run(3);
  ok('打开「导线电流」显示不报错',true);
  S.showI=false; }

console.log('E. 新增元件与示例');
api.loadPreset('nightlight'); run(4);
ok('⑤ 光控小夜灯：求解成功',!!S.res&&S.res.ok);
const led=S.comps.find(c=>c.type==='led');
const ledI=()=>Math.abs(S.net.paths.find(p=>p.comp===led.id).el.I);
const i1=ledI();
S.comps.find(c=>c.type==='ldr').light=0; api.markDirty(); run(4);
const i2=ledI();
ok('⑤ 有光时 LED 熄灭、暗光时点亮',i1<1e-3&&i2>5e-3,'有光 '+(i1*1e3).toFixed(3)+'mA → 暗 '+(i2*1e3).toFixed(1)+'mA');
api.loadPreset('alarm'); run(4);
const bz=S.comps.find(c=>c.type==='buzzer');
const bzI=()=>Math.abs(S.net.paths.find(p=>p.comp===bz.id).el.I);
const b1=bzI();
S.comps.find(c=>c.type==='ntc').T=80; api.markDirty(); run(4);
const b2=bzI();
ok('⑥ 温度报警器：常温不响、升温后蜂鸣器发声',b1<1e-6&&b2>1e-3,'25℃ '+(b1*1e3).toFixed(4)+'mA → 80℃ '+(b2*1e3).toFixed(1)+'mA');

api.loadPreset('current'); run(6);
const curQ=S.comps.find(c=>c.type==='npn'), curRE=S.comps.find(c=>c.name==='RP2');
const curRL=S.comps.find(c=>c.name==='RL'), curA=S.comps.find(c=>c.type==='ammeter');
const curI=()=>Math.abs(S.net.paths.find(p=>p.comp===curA.id).el.I);
const curQE=()=>S.net.paths.find(p=>p.comp===curQ.id).el;
ok('⑦ 恒流源：求解成功且三极管处于放大区',!!S.res&&S.res.ok&&curQE().region==='放大',
   'I='+(curI()*1e3).toFixed(4)+'mA Vce='+curQE().Vce.toFixed(3)+'V');
{ /* 独立估算：分压器戴维南等效 + VBE≈0.73V + 基极电流对分压器的负载效应 */
  const vth=12*2200/(10000+2200), rth=10000*2200/(10000+2200);
  const approx=(vth-0.73)/(50+rth/101)*100/101;
  ok('⑦ 输出电流符合分压偏置恒流公式',Math.abs(curI()-approx)<1e-4,
     '估算 '+(approx*1e3).toFixed(3)+'mA，仿真 '+(curI()*1e3).toFixed(4)+'mA'); }
const curVals=[];
for(const r of [100,235,470]){ curRL.Rmax=r; curRL.k=1; api.markDirty(); run(5); curVals.push(curI()); }
ok('⑦ 负载 100/235/470Ω 时输出保持恒定',Math.max(...curVals)-Math.min(...curVals)<1e-6&&curQE().region==='放大',
   curVals.map(x=>(x*1e3).toFixed(4)).join(' / ')+'mA');
{ const ve=S.res.vn[S.net.refNode({t:'term',c:curQ.id,i:2})];
  const ire=Math.abs(S.net.paths.find(p=>p.comp===curRE.id).el.I), re=curRE.Rmax*curRE.k;
  ok('⑦ 射极电阻满足欧姆定律且 VCE 留有调整余量',Math.abs(ve/re-ire)<1e-6&&curQE().Vce>1,
     'RE='+re.toFixed(1)+'Ω VE='+ve.toFixed(4)+'V IE='+(ire*1e3).toFixed(4)+'mA VCE='+curQE().Vce.toFixed(3)+'V'); }

api.loadPreset('mirror'); run(6);
const mirQ=S.comps.filter(c=>c.type==='npn'), mirA=S.comps.filter(c=>c.type==='ammeter');
const mirRL=S.comps.find(c=>c.name==='RL');
const mirRef=()=>Math.abs(S.net.paths.find(p=>p.comp===mirA[0].id).el.I);
const mirOut=()=>Math.abs(S.net.paths.find(p=>p.comp===mirA[1].id).el.I);
const mirRegion=()=>mirQ.map(q=>S.net.paths.find(p=>p.comp===q.id).el.region).join('/');
ok('⑧ 镜像恒流源：求解成功且两管均处于放大区',!!S.res&&S.res.ok&&mirRegion()==='放大/放大',
   '参考 '+(mirRef()*1e3).toFixed(4)+'mA，输出 '+(mirOut()*1e3).toFixed(4)+'mA');
const mirVals=[]; let mirRatioOK=true;
for(const r of [220,470,680]){ mirRL.Rmax=r; mirRL.k=1; api.markDirty(); run(5); mirVals.push(mirOut());
  mirRatioOK=mirRatioOK&&Math.abs(mirOut()/mirRef()-100/102)<1e-5; }
ok('⑧ 负载 220/470/680Ω 时镜像输出保持恒定',Math.max(...mirVals)-Math.min(...mirVals)<1e-6&&mirRegion()==='放大/放大',
   mirVals.map(x=>(x*1e3).toFixed(4)).join(' / ')+'mA');
ok('⑧ Iout/Iref=β/(β+2)，扣除两支基极电流',mirRatioOK,
   '比例 '+(mirOut()/mirRef()).toFixed(6)+'，理论 '+(100/102).toFixed(6));
mirQ[0].beta=50; mirQ[1].beta=50; api.markDirty(); run(6);
ok('⑧ 两管 β 同为 50 时镜像比例随之改变',Math.abs(mirOut()/mirRef()-50/52)<1e-5,
   '比例 '+(mirOut()/mirRef()).toFixed(6)+'，理论 '+(50/52).toFixed(6));

api.loadPreset('latch'); run(6);
const latchLamp=S.comps.find(c=>c.type==='lamp');
const latchStart=S.comps.find(c=>c.name==='S1 启动'), latchStop=S.comps.find(c=>c.name==='S2 停止');
const latchI=()=>Math.abs(S.net.paths.find(p=>p.comp===latchLamp.id).el.I);
const latchRegions=()=>S.comps.filter(c=>c.type==='npn'||c.type==='pnp').map(q=>S.net.paths.find(p=>p.comp===q.id).el.region).join('/');
ok('⑨ 自锁：初始状态灯泡熄灭',!!S.res&&S.res.ok&&latchI()<1e-6,'灯电流 '+latchI().toExponential(2)+'A');
latchStart.closed=true; api.markDirty(); run(6);
ok('⑨ 闭合启动开关后灯泡点亮',!!S.res&&S.res.ok&&latchI()>0.1,'灯电流 '+(latchI()*1e3).toFixed(3)+'mA');
latchStart.closed=false; api.markDirty(); run(6);
ok('⑨ 启动开关重新断开后仍自锁保持',!!S.res&&S.res.ok&&latchI()>0.02,
   '灯电流 '+(latchI()*1e3).toFixed(3)+'mA，状态 '+latchRegions());
latchStop.closed=false; api.markDirty(); run(6);
ok('⑨ 断开停止开关后解除自锁',!!S.res&&S.res.ok&&latchI()<1e-6,'灯电流 '+latchI().toExponential(2)+'A');
latchStop.closed=true; api.markDirty(); run(6);
ok('⑨ 停止开关重新闭合不会自行启动',!!S.res&&S.res.ok&&latchI()<1e-6&&latchRegions()==='截止/截止',
   '灯电流 '+latchI().toExponential(2)+'A，状态 '+latchRegions());

api.loadPreset('nightlight'); run(3); api.sweepChart();
const tgt1=S.chartData?S.comps.find(c=>c.id===S.chartData.tgtId).name:'(无)';
const ldr=S.comps.find(c=>c.type==='ldr'); S.sel={kind:'comp',id:ldr.id}; api.sweepChart();
ok('选中光敏电阻后，曲线改为扫描光敏电阻',!!S.chartData&&S.chartData.tgtId===ldr.id,
   '默认扫描 '+tgt1+' → 选中后 '+S.comps.find(c=>c.id===S.chartData.tgtId).name);
ok('光敏电阻曲线横轴是阻值',S.chartData.xs[0]>S.chartData.xs[S.chartData.xs.length-1]*5,
   S.chartData.xs[0].toFixed(0)+'Ω → '+S.chartData.xs[S.chartData.xs.length-1].toFixed(0)+'Ω');

console.log('F. 连续色相电流映射与右侧图例');
ok('低于 100 nA、零值和非法值不进入色相映射',
   api.currentLevel(0)===null&&api.currentLevel(9.999e-8)===null&&api.currentLevel(NaN)===null&&api.currentLevel(Infinity)===null
   &&api.currentHue(9.999e-8)===null&&api.currentRGB(0)===null);
ok('色相端点：100 nA 为 205°（青蓝），1 A 为 0°（红）',
   api.currentHue(1e-7)===205&&api.currentHue(1)===0);
ok('每增大 10 倍，颜色按相同的步长变化（1 μA～1 A；更小的电流算最青蓝）',
   Math.abs(api.currentLevel(1e-7))<1e-12&&Math.abs(api.currentLevel(1e-6))<1e-12
   &&Math.abs(api.currentLevel(1e-3)-0.5)<1e-12&&Math.abs(api.currentLevel(1)-1)<1e-12
   &&Math.abs(api.currentHue(1e-6)-205)<1e-9&&Math.abs(api.currentHue(1e-3)-(205-205*0.5))<1e-9);
{
  const samples=[1e-6,1e-5,1e-4,1e-3,1e-2,1e-1,1];
  const hues=samples.map(a=>api.currentHue(a));
  ok('电流增大时色相单调从蓝端移向红端',hues.every((h,i)=>i===0||h<hues[i-1]),hues.map(h=>h.toFixed(0)+'°').join(' → '));
  const rgbs=samples.map(a=>api.currentRGB(a));
  ok('RGB 亮度固定（不靠深浅表示电流），颜色只随色相变化',
     rgbs.every(rgb=>Math.abs((Math.max(...rgb)+Math.min(...rgb))/2-0.46*255)<1.5),
     rgbs.map(r=>'('+r.join(',')+')').join(' '));
  ok('不同电流色相不同 → 颜色不同',new Set(samples.map(a=>api.currentColor(a))).size===samples.length);
}
ok('同一电流始终得到相同颜色字符串',api.currentColor(0.02)===api.currentColor(0.02));
ok('电流方向不影响颜色',api.currentColor(-0.02)===api.currentColor(0.02));
ok('超过 1 A 后保持红色',api.currentColor(1)===api.currentColor(1000));
ok('输出是实际 rgb() 颜色且不同电流颜色不同',
   /^rgb\(\d+,\d+,\d+\)$/.test(api.currentColor(0.02))&&api.currentColor(0.01)!==api.currentColor(0.02));
ok('截止档统一为灰色',api.currentColor(0)===api.currentColor(5e-8)&&api.currentColor(0)==='#94a3b8');
{
  const legend=getEl('currentLegend').innerHTML;
  ok('右侧显示连续颜色渐变条及电流刻度',
     legend.includes('linear-gradient')&&legend.includes('1 A')&&legend.includes('1 μA'));
  ok('右侧图例保留灰色截止档',legend.includes('&lt; 100 nA'));
  ok('图例用「颜色 + 箭头速度」表示电流，不靠深浅，也不再出现「对数」这种词',
     legend.includes('不靠深浅')&&legend.includes('箭头也越快')&&!legend.includes('对数'));
  ok('图例示例写的是电流值而不是 rgb 字符串',
     legend.includes('1.0 μA')&&legend.includes('100.0 μA')&&legend.includes('10.00 mA')&&!/>rgb\(/.test(legend));
  ok('产品仍未加入旧白点或元件内部电流绘制',
     !html.includes('function drawFlows')&&!html.includes('arc(x,y,2.9')&&!html.includes("'Ib='+fmtI"));
}

console.log('G. 实际导线色相配色');
api.loadPreset('series'); S.comps.find(c=>c.type==='rheostat').k=0; api.markDirty(); run(4);
const highI=Math.abs([...S.net.wireEls.values()][0].I), highHue=api.currentHue(highI);
ok('串联电路同一电流的所有外部导线使用同一颜色',
   S.wires.length>0&&S.wires.every(w=>api.wireCurrentColor(w)===api.currentColor(highI)),
   'I='+(highI*1e3).toFixed(2)+'mA '+api.currentColor(highI)+' 色相 '+highHue.toFixed(1)+'°');
{
  const rp=S.comps.find(c=>c.type==='rheostat'); rp.k=0.94; api.markDirty(); run(4);
  const currents=[...S.net.wireEls.values()].map(e=>Math.abs(e.I)), lowI=currents[0], lowHue=api.currentHue(lowI);
  ok('电流减小后全部导线同步变色（色相向蓝端移动），电流增大则向红端移动',
     S.wires.every(w=>api.wireCurrentColor(w)===api.currentColor(lowI))
     &&lowHue>highHue+5&&Math.max(...currents)-Math.min(...currents)<1e-8,
     (highI*1e3).toFixed(2)+'mA '+api.currentColor(highI)+'（'+highHue.toFixed(1)+'°）→ '
     +(lowI*1e3).toFixed(2)+'mA '+api.currentColor(lowI)+'（'+lowHue.toFixed(1)+'°）');
  const w=S.wires[0], colored=api.wireCurrentColor(w);
  S.currentColors=false; const plain=api.wireCurrentColor(w);
  ok('关闭电流配色后恢复节点配色，不再显示电流强度',plain!==colored);
  S.currentColors=true;
}
api.loadPreset('latch'); run(4);
{
  const lamp=S.comps.find(c=>c.type==='lamp');
  const w=S.wires.find(w=>(w.a.t==='term'&&w.a.c===lamp.id)||(w.b.t==='term'&&w.b.c===lamp.id));
  ok('自锁初始截止时灯泡导线为灰色',!!w&&api.wireCurrentColor(w)==='#94a3b8');
}

console.log('H. 自制模板：新建 / 保存 / 加载 / 导入 / 导出');
{
  const strip=t=>JSON.stringify({c:t.comps,w:t.wires,p:t.points});
  api.setTPLS([]); api.tplStoreSet([]); localStorage.clear();

  /* 打包 */
  api.loadPreset('nightlight'); run(4);
  const pack=api.tplPack('我的小夜灯');
  ok('打包：结构完整',pack.app==='circuit-sim'&&pack.v===1&&pack.name==='我的小夜灯'
     &&Array.isArray(pack.comps)&&Array.isArray(pack.wires)&&Array.isArray(pack.points)
     &&pack.comps.length===S.comps.length&&pack.wires.length===S.wires.length&&pack.points.length===S.points.length,
     '元件 '+pack.comps.length+' 导线 '+pack.wires.length+' 连接点 '+pack.points.length);
  ok('打包是深拷贝（之后改电路不影响已存的模板）',
     (()=>{ const before=pack.comps.find(c=>c.type==='ldr').light;
             S.comps.find(c=>c.type==='ldr').light=0;
             const after=pack.comps.find(c=>c.type==='ldr').light;
             S.comps.find(c=>c.type==='ldr').light=before; return before===after; })());
  ok('可调元件参数与开关状态都进了模板',
     pack.comps.some(c=>c.type==='rheostat'&&c.k===0.5)&&pack.comps.some(c=>c.type==='ldr'&&c.light===50)
     &&pack.comps.some(c=>c.type==='vcc'&&c.V===5));

  /* 校验：合法文件 */
  const text=api.tplExportText(pack);
  const r1=api.tplParse(text);
  ok('导出的文件能原样读回',r1.ok&&strip(r1.tpl)===strip(pack),
     r1.ok?('元件 '+r1.tpl.comps.length+' 导线 '+r1.tpl.wires.length):r1.err);

  /* 校验：坏文件必须整份拒绝 */
  const bad=[
    ['不是 JSON','这不是 json'],
    ['不是对象','[1,2,3]'],
    ['别的程序导出的','{"app":"other","v":1,"comps":[],"wires":[],"points":[]}'],
    ['版本不匹配',JSON.stringify(Object.assign({},pack,{v:99}))],
    ['缺少数组',JSON.stringify({app:'circuit-sim',v:1,comps:[]})],
    ['不认识的元件',JSON.stringify(Object.assign({},pack,{comps:[{id:1,type:'nope',x:0,y:0}]}))],
    ['元件编号重复',JSON.stringify(Object.assign({},pack,{comps:[pack.comps[0],pack.comps[0]]}))],
    ['元件位置缺失',JSON.stringify(Object.assign({},pack,{comps:[{id:1,type:'resistor',x:'a',y:0}]}))],
    ['导线接到不存在的引脚',JSON.stringify(Object.assign({},pack,{wires:[{id:1,a:{t:'term',c:9999,i:0},b:{t:'term',c:pack.comps[0].id,i:0}}]}))],
    ['导线接到不存在的连接点',JSON.stringify(Object.assign({},pack,{wires:[{id:1,a:{t:'pt',p:9999},b:{t:'term',c:pack.comps[0].id,i:0}}]}))],
    ['引脚序号越界',JSON.stringify(Object.assign({},pack,{wires:[{id:1,a:{t:'term',c:pack.comps[0].id,i:7},b:{t:'term',c:pack.comps[0].id,i:0}}]}))],
    ['导线编号重复',JSON.stringify(Object.assign({},pack,{wires:[pack.wires[0],pack.wires[0]]}))]
  ];
  let allRejected=true; const errs=[];
  for(const [nm,txt] of bad){ const r=api.tplParse(txt); if(r.ok){ allRejected=false; errs.push(nm+' 竟然通过了'); } }
  ok('坏文件全部被拒绝（一项不合格就整份不收）',allRejected,errs.join('；')||bad.length+' 种坏数据均被拒绝');

  /* 参数清洗 */
  const dirty=JSON.parse(text);
  dirty.comps.forEach(c=>{ if(c.type==='resistor') c.R='abc'; if(c.type==='rheostat') c.k=7; if(c.type==='ldr') c.light=-50; });
  const r2=api.tplParse(JSON.stringify(dirty));
  ok('非法参数回退默认值 / 夹到合法范围',
     r2.ok&&r2.tpl.comps.find(c=>c.type==='resistor').R===10
     &&r2.tpl.comps.find(c=>c.type==='rheostat').k===1
     &&r2.tpl.comps.find(c=>c.type==='ldr').light===0,
     r2.ok?('R=10 k=1 light=0'):r2.err);

  /* 加载与撤销 */
  const before=strip({comps:S.comps,wires:S.wires,points:S.points});
  api.loadPreset('series'); run(3);
  api.tplApply(r1.tpl); run(4);
  ok('加载模板后电路可求解',!!S.res&&S.res.ok&&S.comps.length===pack.comps.length,
     '元件 '+S.comps.length+'，电流 '+[...S.net.wireEls.values()][0].I.toExponential(2)+' A');
  api.undo(); run(3);
  ok('加载后 Ctrl+Z 能回到上一份电路',S.comps.length===3&&!!S.res&&S.res.ok,'元件 '+S.comps.length);

  /* 模板库：保存 / 覆盖 / 导入重名 */
  api.setTPLS([]); api.tplStoreSet([]);
  const s1=api.tplSaveCurrent('模板A');
  ok('保存当前电路进模板库',s1.ok&&api.getTPLS().length===1&&api.getTPLS()[0].name==='模板A');
  const s2=api.tplSaveCurrent('模板A');
  ok('同名保存 = 覆盖更新（库不膨胀）',s2.ok&&s2.overwrote===true&&api.getTPLS().length===1);
  const im=api.tplImportText(text);
  ok('导入模板文件入库，且不覆盖已有模板',im.ok&&api.getTPLS().length===2
     &&im.tpl.name==='我的小夜灯'&&api.getTPLS()[0].name==='模板A');
  api.setTPLS([{name:'我的小夜灯'}]);
  const im2=api.tplImportText(text);
  ok('重名时加「（2）」',im2.ok&&im2.tpl.name==='我的小夜灯（2）'&&api.getTPLS().length===2,im2.ok?im2.tpl.name:im2.err);
  api.setTPLS([{name:'我的小夜灯'},{name:'我的小夜灯（2）'}]);
  const im3=api.tplImportText(text);
  ok('连续重名时序号递增',im3.ok&&im3.tpl.name==='我的小夜灯（3）',im3.ok?im3.tpl.name:im3.err);
  const nBefore=api.getTPLS().length;
  const bad2=api.tplImportText('{"app":"circuit-sim","v":1,"comps":"oops"}');
  ok('导入坏文件不入库、画布不动',bad2.ok===false&&api.getTPLS().length===nBefore&&!!bad2.err,bad2.err);

  /* localStorage 往返 + 坏条目过滤 */
  api.setTPLS([]); api.tplStoreSet([r1.tpl]);
  const back=api.tplStoreGet();
  ok('模板库存进 localStorage 再读出',back.length===1&&strip(back[0])===strip(r1.tpl));
  lsStore['circuit-sim.templates.v1']=JSON.stringify([r1.tpl,{app:'circuit-sim',v:1,comps:[{id:1,type:'zzz',x:0,y:0}],wires:[],points:[]}]);
  ok('读出时坏条目被自动丢掉',api.tplStoreGet().length===1);
  lsStore['circuit-sim.templates.v1']='不是 JSON';
  ok('localStorage 被写坏时不报错、返回空库',api.tplStoreGet().length===0);

  /* 文件名与空画布 */
  ok('导出文件名过滤非法字符',api.tplFileName('a/b:c*d?e')==='a_b_c_d_e.circuit.json'
     &&api.tplFileName('')==='模板.circuit.json'&&api.tplFileName('  我的模板  ')==='我的模板.circuit.json',
     api.tplFileName('a/b:c*d?e'));
  api.loadPreset('series'); run(2);
  S.comps=[]; S.wires=[]; S.points=[]; api.markDirty(); run(2);
  const s3=api.tplSaveCurrent('空的');
  ok('空画布不允许保存为模板',s3.ok===false&&!!s3.err,s3.err);
  api.loadPreset('series'); run(2);
  api.setTPLS([]); api.tplStoreSet([]); localStorage.clear();
}

console.log('I. 框选 / 批量移动 / 批量删除 / 节点');
{
  const cvEl2=getEl('cv');
  const upW=()=>cvEl2._L.pointerup[0]({});
  const key=k=>winL.keydown[0]({key:k,target:{tagName:'CANVAS'},preventDefault(){}});
  const E=()=>S.comps.find(c=>c.type==='source');
  const RP=()=>S.comps.find(c=>c.type==='rheostat');

  /* 几何纯函数 */
  const R={x0:0,y0:0,x1:100,y1:100};
  ok('线段与矩形：完全在内 / 完全在外 / 穿过 / 擦边',
     api.segRectHit(10,10,90,90,R)===true && api.segRectHit(200,200,300,300,R)===false
     &&api.segRectHit(-50,50,150,50,R)===true && api.segRectHit(50,-50,50,150,R)===true
     &&api.segRectHit(-50,-50,150,-50,R)===false,
     'in/out/cross/edge');
  api.loadPreset('series'); run(3);
  { const b=api.compBox(E()), t0=api.termPos(E(),0), t1=api.termPos(E(),1);
    ok('元件包围盒把两个引脚都包进去（旋转后也成立）',
       t0.x>=b.x0&&t0.x<=b.x1&&t0.y>=b.y0&&t0.y<=b.y1&&t1.x>=b.x0&&t1.x<=b.x1&&t1.y>=b.y0&&t1.y<=b.y1,
       JSON.stringify(b)); }

  /* 拉框全选 */
  api.setTool('box');
  ok('切到框选工具',S.tool==='box');
  const nW=S.wires.length;
  downW(60,60); moveW(620,420); upW();
  ok('拉框选中全部元件',S.multi.comps.length===3,'元件 '+S.multi.comps.length);
  ok('拉框选中全部连接点',S.multi.points.length===2,'连接点 '+S.multi.points.length);
  ok('拉框选中全部导线',S.multi.wires.length===nW,'导线 '+S.multi.wires.length+'/'+nW);
  ok('拉框不会误选节点',S.node===null);

  /* 整体移动 */
  const snap0=S.comps.map(c=>({id:c.id,x:c.x,y:c.y})), snapP0=S.points.map(p=>({id:p.id,x:p.x,y:p.y}));
  downW(330,140); moveW(370,160); upW(); run(3);
  ok('拖动其中一个 → 全部元件一起移动',
     S.comps.every(c=>{ const o=snap0.find(q=>q.id===c.id); return c.x===o.x+40&&c.y===o.y+20; }),
     S.comps.map(c=>c.x+','+c.y).join(' | '));
  ok('连接点也一起移动',S.points.every(p=>{ const o=snapP0.find(q=>q.id===p.id); return p.x===o.x+40&&p.y===o.y+20; }));
  ok('整体移动后电路仍可求解',!!S.res&&S.res.ok);
  api.undo(); run(3);
  ok('撤销后全部回到原位',S.comps.every(c=>{ const o=snap0.find(q=>q.id===c.id); return c.x===o.x&&c.y===o.y; }));

  /* 局部框选 */
  api.multiClear();
  downW(250,80); moveW(420,200); upW();
  ok('局部框只选中框内的元件',S.multi.comps.length===1&&api.multiHas('comps',RP().id),'元件 '+S.multi.comps.length);
  ok('局部框不会选到框外的连接点',S.multi.points.length===0);

  /* Shift 追加 */
  api.multiClear();
  downW(250,80); moveW(420,200); upW();
  const n1=S.multi.comps.length;
  downW(100,220,0,true); moveW(200,380); upW();
  ok('按住 Shift 再拉框 = 追加到已选',S.multi.comps.length===n1+1,'元件 '+S.multi.comps.length);
  downW(60,60); moveW(620,420); upW();
  ok('不按 Shift 再拉框 = 重新选择',S.multi.comps.length===3,'元件 '+S.multi.comps.length);

  /* Esc 清空 */
  key('Escape');
  ok('Esc 清空多选',api.multiCount()===0);

  /* 批量删除（Delete 键） */
  api.multiClear();
  downW(60,60); moveW(620,420); upW();
  const before={c:S.comps.length,w:S.wires.length,p:S.points.length};
  key('Delete'); run(2);
  ok('Delete 键批量删除全部选中',S.comps.length===0&&S.wires.length===0&&S.points.length===0,
     '元件 '+before.c+'→'+S.comps.length+' 导线 '+before.w+'→'+S.wires.length+' 连接点 '+before.p+'→'+S.points.length);
  api.undo(); run(3);
  ok('批量删除可撤销',S.comps.length===before.c&&S.wires.length===before.w&&S.points.length===before.p);

  /* 右键批量删除 */
  api.multiClear();
  downW(250,80); moveW(420,200); upW();
  const nComp=S.comps.length;
  downW(330,140,2); run(2);
  ok('框选模式下右键 = 批量删除',S.comps.length===nComp-1&&api.multiCount()===0,'元件 '+nComp+'→'+S.comps.length);
  api.undo(); run(3);

  /* 单击元件 = 只选它一个并可拖走 */
  api.multiClear();
  downW(330,140); moveW(330,180); upW();
  ok('单击元件只选它一个',S.multi.comps.length===1&&api.multiHas('comps',RP().id));
  ok('单击后直接拖动只移动它自己',RP().y===180,'RP1 y='+RP().y);
  api.undo(); run(2);

  /* 单击导线 */
  api.multiClear();
  { const w=S.wires[0], a=api.refPos(w.a), b=api.refPos(w.b);
    downW((a.x+b.x)/2,(a.y+b.y)/2); upW();
    ok('单击导线只选这根导线',S.multi.wires.length===1&&S.multi.comps.length===0); }

  /* 节点：单击引脚 → 选中节点，可接线 / 删线路 */
  api.multiClear();
  const t0=api.termPos(E(),0);
  downW(t0.x,t0.y); upW();
  ok('单击引脚 = 选中节点（不再直接进入接线）',!!S.node&&S.node.t==='term'&&S.node.i===0&&!S.wiring,
     JSON.stringify(S.node));
  ok('节点上连着 1 根导线',api.nodeWires(S.node).length===1);
  { const nw=S.wires.length;
    const n=api.nodeDeleteWires(S.node);
    ok('删除节点上的线路',n===1&&S.wires.length===nw-1,'删掉 '+n+' 根');
    api.undo(); run(2); }
  { const t1=api.termPos(E(),1);
    api.multiClear(); downW(t1.x,t1.y); upW();
    const w2=api.nodeWires(S.node)[0];
    S.wiring={ref:S.node};
    downW(api.refPos(w2.b).x,api.refPos(w2.b).y); upW(); run(2);
    ok('选中节点后可以从它接线',S.wiring===null&&S.wires.length>=5,'导线 '+S.wires.length);
    api.undo(); run(2); }

  /* 节点：连接点 */
  api.multiClear();
  const p1=S.points[0];
  downW(p1.x,p1.y); upW();
  ok('单击连接点 = 选中这个连接点',!!S.node&&S.node.t==='pt'&&S.node.p===p1.id,JSON.stringify(S.node));
  { const np=S.points.length, nw=S.wires.length;
    ok('删除连接点会连同它的导线一起删',api.nodeDeletePoint(S.node)===true
       &&S.points.length===np-1&&S.wires.length<nw,'连接点 '+np+'→'+S.points.length+' 导线 '+nw+'→'+S.wires.length);
    api.undo(); run(2); }

  /* 切换工具会清空多选 */
  api.multiClear(); downW(60,60); moveW(620,420); upW();
  api.setTool('select');
  ok('切回选择工具时清空多选',api.multiCount()===0&&S.tool==='select');
  api.loadPreset('series'); run(2);
}

console.log('J. 三极管工作状态与发射结箭头');
{
  /* 箭头几何：必须画在发射极引线上，并且沿着引线指 */
  const A=api.bjtArrow(false), B=api.bjtArrow(true);
  const onSeg=(a,x1,y1,x2,y2)=>{ const dx=x2-x1, dy=y2-y1, L=Math.hypot(dx,dy);
    const t=((a.x-x1)*dx+(a.y-y1)*dy)/(L*L); if(t<0||t>1) return false;
    return Math.abs((a.x-x1)*dy-(a.y-y1)*dx)/L<1e-6; };
  const par=(a,x1,y1,x2,y2)=>{ const dx=x2-x1, dy=y2-y1, L=Math.hypot(dx,dy);
    return Math.abs(a.ux*dy-a.uy*dx)/L<1e-6; };
  ok('NPN 箭头画在发射极引线上（下方那根）',onSeg(A,-4,10,40,40),JSON.stringify(A));
  ok('PNP 箭头画在发射极引线上（上方那根）',onSeg(B,-4,-10,40,-40),JSON.stringify(B));
  ok('NPN 箭头方向与引线平行',par(A,-4,10,40,40));
  ok('PNP 箭头方向与引线平行（旧版本与引线垂直，所以看起来歪了）',par(B,-4,-10,40,-40));
  ok('NPN 箭头指向引脚（朝外）',A.ux*44+A.uy*30>0);
  ok('PNP 箭头指向基区（朝内）',B.ux*44+B.uy*(-30)<0);
  ok('PNP 箭头不再是旧版本那个朝左上的方向',!(B.ux<0&&B.uy<0));
}
{
  /* 发射极开路（用户截图里的电路）：电流只走「基极 → 集电极」，不能叫饱和 */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig=''; S.sel=null;
  const V=api.addComp('vcc',300,100,0,{V:5}), G=api.addComp('gnd',300,600,0,{});
  const R1=api.addComp('resistor',500,200,1,{R:10}), L1=api.addComp('lamp',500,340,1,{R:10});
  const Q1=api.addComp('npn',500,500,0,{beta:100}), Q2=api.addComp('npn',300,400,2,{beta:100});
  const SW=api.addComp('switch',300,220,1,{closed:false});
  const pA=api.addPoint(300,140), pB=api.addPoint(500,260), pC=api.addPoint(500,400), pF=api.addPoint(300,300), pG=api.addPoint(400,460);
  const T=(c,i)=>({t:'term',c:c.id,i}), PT=p=>({t:'pt',p:p.id});
  api.addWire(T(V,0),PT(pA)); api.addWire(PT(pA),T(R1,0)); api.addWire(T(R1,1),PT(pB));
  api.addWire(PT(pB),T(L1,0)); api.addWire(T(L1,1),PT(pC));
  api.addWire(PT(pC),T(Q1,0)); api.addWire(PT(pC),T(Q2,1));
  api.addWire(T(Q2,0),PT(pG)); api.addWire(PT(pG),T(Q1,1));
  api.addWire(T(Q1,2),T(G,0));
  api.addWire(T(Q2,2),PT(pF)); api.addWire(PT(pF),T(SW,0)); api.addWire(T(SW,1),PT(pA));
  api.markDirty(); run(6);
  const e2=S.net.paths.find(p=>p.comp===Q2.id).el;
  ok('发射极开路：状态是「集电结导通」而不是饱和',e2.region==='集电结导通',
     e2.region+' Ib='+(e2.Ib*1e3).toFixed(2)+'mA Ic='+(e2.Ic*1e3).toFixed(2)+'mA Ie='+(e2.Ie*1e3).toFixed(3)+'mA');
  ok('发射极里确实没有电流',Math.abs(e2.Ie)<1e-6,'Ie='+e2.Ie.toExponential(2)+' A');
  ok('发射极开路时电流低于导线配色阈值',api.currentLevel(Math.abs(e2.Ie))===null,
     'Ie='+e2.Ie.toExponential(2)+' A');
  ok('基极电流与集电极电流是同一股（大小相等）',Math.abs(Math.abs(e2.Ib)-Math.abs(e2.Ic))<1e-9);
  ok('另一只三极管仍正常放大',S.net.paths.find(p=>p.comp===Q1.id).el.region==='放大');
}
{
  /* 集电极开路：只有发射结导通 */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig='';
  const V=api.addComp('vcc',300,100,0,{V:5}), G=api.addComp('gnd',300,600,0,{});
  const RB=api.addComp('resistor',500,200,1,{R:1000}), Q=api.addComp('npn',500,400,0,{beta:100});
  const T=(c,i)=>({t:'term',c:c.id,i});
  api.addWire(T(V,0),T(RB,0)); api.addWire(T(RB,1),T(Q,1)); api.addWire(T(Q,2),T(G,0));
  api.markDirty(); run(6);
  const e=S.net.paths.find(p=>p.comp===Q.id).el;
  ok('集电极开路：状态是「发射结导通」',e.region==='发射结导通'&&Math.abs(e.Ic)<1e-6,
     e.region+' Ib='+(e.Ib*1e3).toFixed(2)+'mA Ic='+e.Ic.toExponential(1)+' Ie='+(e.Ie*1e3).toFixed(2)+'mA');
}
{
  /* 倒置：集电结正偏、发射结反偏 */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig='';
  const V=api.addComp('vcc',300,100,0,{V:5}), G=api.addComp('gnd',300,600,0,{});
  const RB=api.addComp('resistor',500,200,1,{R:10000}), RC=api.addComp('resistor',700,400,1,{R:1000});
  const Q=api.addComp('npn',500,400,0,{beta:100});
  const T=(c,i)=>({t:'term',c:c.id,i});
  api.addWire(T(V,0),T(RB,0)); api.addWire(T(RB,1),T(Q,1));
  api.addWire(T(V,0),T(Q,2));
  api.addWire(T(Q,0),T(RC,0)); api.addWire(T(RC,1),T(G,0));
  api.markDirty(); run(6);
  const e=S.net.paths.find(p=>p.comp===Q.id).el;
  ok('倒置：集电结正偏、发射结反偏',e.region==='倒置',
     e.region+' Ube='+e.Vbe.toFixed(3)+' Ubc='+e.Vbc.toFixed(3)+' Ib='+(e.Ib*1e6).toFixed(1)+'μA Ic='+(e.Ic*1e3).toFixed(2)+'mA Ie='+(e.Ie*1e3).toFixed(2)+'mA');
}
{
  /* 截止：基极悬空 */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig='';
  const V=api.addComp('vcc',300,100,0,{V:5}), G=api.addComp('gnd',300,600,0,{});
  const RC=api.addComp('resistor',700,400,1,{R:1000}), Q=api.addComp('npn',500,400,0,{beta:100});
  const T=(c,i)=>({t:'term',c:c.id,i});
  api.addWire(T(V,0),T(RC,0)); api.addWire(T(RC,1),T(Q,0)); api.addWire(T(Q,2),T(G,0));
  api.markDirty(); run(6);
  const e=S.net.paths.find(p=>p.comp===Q.id).el;
  ok('基极悬空：截止',e.region==='截止',e.region+' Ic='+e.Ic.toExponential(1));
}

console.log('K. 元件镜像');
{
  /* 几何：镜像只把本地 x 取反，再照常旋转 */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig=''; S.sel=null;
  const Q=api.addComp('npn',400,300,0,{beta:100});
  const rel=i=>{ const p=api.termPos(Q,i); return [+(p.x-Q.x).toFixed(2),+(p.y-Q.y).toFixed(2)]; };
  ok('未镜像：基极在左、C 在右上、E 在右下',
     JSON.stringify(rel(0))==='[40,-60]'&&JSON.stringify(rel(1))==='[-60,0]'&&JSON.stringify(rel(2))==='[40,60]',
     JSON.stringify([rel(0),rel(1),rel(2)]));
  Q.mx=1;
  ok('镜像后：基极跑到右边，引脚编号不变',
     JSON.stringify(rel(1))==='[60,0]'&&JSON.stringify(rel(0))==='[-40,-60]'&&JSON.stringify(rel(2))==='[-40,60]',
     JSON.stringify([rel(0),rel(1),rel(2)]));
  Q.mx=0;
  /* 包围盒跟着镜像 */
  const b0=api.compBox(Q), b1=(()=>{ Q.mx=1; const b=api.compBox(Q); Q.mx=0; return b; })();
  ok('包围盒关于元件中心左右对称',b0.x0===Q.x-60&&b0.x1===Q.x+44&&b1.x0===Q.x-44&&b1.x1===Q.x+60,
     '镜像前 x∈['+(b0.x0-Q.x)+','+(b0.x1-Q.x)+'] 镜像后 x∈['+(b1.x0-Q.x)+','+(b1.x1-Q.x)+']');
  Q.mx=0;
  /* 命中检测：点镜像后的基极引脚位置要命中基极 */
  Q.mx=1;
  const tb=api.termPos(Q,1), hit=api.hitTest({x:tb.x,y:tb.y});
  ok('点镜像后的基极引脚 → 命中基极（不是别的引脚）',!!hit&&hit.kind==='term'&&hit.i===1,JSON.stringify(hit&&{k:hit.kind,i:hit.i}));
  const inside=api.hitTest({x:Q.x+30,y:Q.y});
  ok('点镜像后的符号内部 → 命中元件',!!inside&&inside.kind==='comp');
  Q.mx=0; api.markDirty(); run(2);
}
{
  /* 屏幕左右 / 上下镜像：所有引脚的屏幕坐标关于元件中心翻转。
     注意 undo() 会把元件换成快照里的新对象，所以每次都要重新取一次元件。 */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig=''; S.sel=null;
  const qid=api.addComp('npn',400,300,0,{beta:100}).id;
  const get=()=>api.compById(qid);
  for(let rot=0;rot<4;rot++){
    let Q=get(); Q.rot=rot; Q.mx=0; S.sel={kind:'comp',id:qid};
    const before=[0,1,2].map(i=>api.termPos(Q,i));
    api.mirrorSel(false);
    Q=get();
    const after=[0,1,2].map(i=>api.termPos(Q,i));
    ok('rot='+rot+' 左右镜像：三个引脚的屏幕 x 关于中心取反',
       after.every((p,i)=>Math.abs((p.x-Q.x)+(before[i].x-Q.x))<1e-6&&Math.abs(p.y-before[i].y)<1e-6),
       'rot '+rot+'→'+Q.rot+' mx='+Q.mx);
    api.undo();
    Q=get(); Q.rot=rot; Q.mx=0; S.sel={kind:'comp',id:qid};
    const b2=[0,1,2].map(i=>api.termPos(Q,i));
    api.mirrorSel(true);
    Q=get();
    const a2=[0,1,2].map(i=>api.termPos(Q,i));
    ok('rot='+rot+' 上下镜像：三个引脚的屏幕 y 关于中心取反',
       a2.every((p,i)=>Math.abs((p.y-Q.y)+(b2[i].y-Q.y))<1e-6&&Math.abs(p.x-b2[i].x)<1e-6),
       'rot '+rot+'→'+Q.rot+' mx='+Q.mx);
    api.undo();
  }
  /* 连续镜像两次回到原样 */
  let Q=get(); Q.rot=0; Q.mx=0; S.sel={kind:'comp',id:qid};
  const p0=[0,1,2].map(i=>api.termPos(Q,i));
  api.mirrorSel(false); api.mirrorSel(false);
  Q=get();
  ok('左右镜像两次 = 回到原样',[0,1,2].every(i=>{ const p=api.termPos(Q,i); return Math.abs(p.x-p0[i].x)<1e-6&&Math.abs(p.y-p0[i].y)<1e-6; }));
  api.undo(); api.undo();
}
{
  /* 镜像不改变电路含义：解出来的电位和电流完全一样 */
  api.loadPreset('switch'); run(5);
  const q=S.comps.find(c=>c.type==='npn');
  const vn0=Array.from(S.res.vn), cur0=S.net.paths.map(p=>Number(p.el[p.pick])||0);
  S.sel={kind:'comp',id:q.id}; api.mirrorSel(false); run(5);
  const vn1=Array.from(S.res.vn), cur1=S.net.paths.map(p=>Number(p.el[p.pick])||0);
  ok('镜像后各节点电位完全不变',vn0.length===vn1.length&&vn0.every((v,i)=>Math.abs(v-vn1[i])<1e-9));
  ok('镜像后各支路电流完全不变',cur0.length===cur1.length&&cur0.every((v,i)=>Math.abs(v-cur1[i])<1e-9));
  ok('镜像后三极管仍正常放大',S.net.paths.find(p=>p.comp===q.id).el.region==='放大');
  api.undo(); run(3);
}
{
  /* 多选镜像 */
  api.loadPreset('series'); run(3);
  const ids=S.comps.map(c=>c.id);
  S.tool='box'; S.multi={comps:ids.slice(),points:[],wires:[]};
  const before=S.comps.map(c=>api.termPos(c,0).x-c.x);
  api.mirrorSel(false);
  const after=S.comps.map(c=>api.termPos(c,0).x-c.x);
  ok('框选多选：全部选中元件一起镜像',S.comps.every((c,i)=>Math.abs(after[i]+before[i])<1e-6),
     before.map(v=>v.toFixed(0)).join('/')+' → '+after.map(v=>v.toFixed(0)).join('/'));
  api.undo(); S.tool='select'; S.multi={comps:[],points:[],wires:[]}; run(2);
}
{
  /* 模板：镜像标记能存能读，坏值被清洗 */
  api.loadPreset('switch'); run(3);
  const q=S.comps.find(c=>c.type==='npn'); q.mx=1;
  const pack=api.tplPack('镜像测试');
  ok('模板打包保留镜像标记',pack.comps.find(c=>c.id===q.id).mx===1);
  const tpl=api.tplParse(JSON.stringify(pack));
  ok('模板读回保留镜像标记',tpl.ok&&tpl.tpl.comps.find(c=>c.id===q.id).mx===1);
  const bad=JSON.parse(JSON.stringify(pack));
  bad.comps[0].mx=2; bad.comps[1].mx='x';
  const tpl2=api.tplParse(JSON.stringify(bad));
  ok('模板里写坏的镜像值被清洗成 0',tpl2.ok&&tpl2.tpl.comps[0].mx===0&&tpl2.tpl.comps[1].mx===0,
     tpl2.ok?(tpl2.tpl.comps[0].mx+' / '+tpl2.tpl.comps[1].mx):tpl2.err);
  q.mx=0;
  api.loadPreset('series'); run(2);
}

console.log('L. 电流流动效果：速度随电流变化 + 色相变化');
{
  ok('箭头速度映射为 12~140 px/s（对数映射），默认倍率 ×1',
     api.FLOW_SPEED_MIN===12&&api.FLOW_SPEED_MAX===140&&S.flowSpeedGain===1&&S.flowColorGain===1);
  const sps=[1e-6,1e-5,1e-4,1e-3,1e-2,1e-1,1].map(a=>api.flowSpeed(a));
  ok('电流越大箭头越快，每增大 10 倍速度乘以相同倍率',
     sps.every((v,i)=>i===0||(v>sps[i-1]&&Math.abs(v/sps[i-1]-Math.pow(140/12,1/6))<1e-9)),
     sps.map(v=>v.toFixed(1)).join(' → ')+' px/s');
  ok('低于 100 nA 不画箭头（速度 0），超过 1 A 封顶',
     api.flowSpeed(0)===0&&api.flowSpeed(9.99e-8)===0&&api.flowSpeed(1)===140&&api.flowSpeed(1000)===140);
  api.loadPreset('series'); run(4);
  const rp=S.comps.find(c=>c.type==='rheostat'); rp.k=0; api.markDirty(); run(4);
  const wA=S.wires[0], eA=S.net.wireEls.get(wA.id);
  const aA=api.refPos(wA.a), bA=api.refPos(wA.b);
  const expA=eA.I>=0?{x:bA.x-aA.x,y:bA.y-aA.y}:{x:aA.x-bA.x,y:aA.y-bA.y};
  const ptsA=api.flowArrowPoints(wA);
  ok('通电导线画出箭头，朝向与实际电流方向一致',
     ptsA.length>0&&ptsA.every(p=>Math.abs(p.ux*expA.y-p.uy*expA.x)<1e-9&&p.ux*expA.x+p.uy*expA.y>0),
     'I='+(eA.I*1e3).toFixed(1)+'mA 速度 '+api.flowSpeed(eA.I).toFixed(1)+'px/s 箭头 '+ptsA.length+' 个');
  ok('箭头颜色与导线一样随电流色相变化（填充色 = 当前电流颜色，白色描边）',
     api.flowArrowColor(eA.I)===api.currentColor(eA.I)&&html.includes('ctx.fillStyle=flowArrowColor(e.I)')
     &&html.includes("ctx.strokeStyle='rgba(255,255,255,.95)'"));
  S.currentColors=false;
  ok('关闭电流配色后箭头改用中性深色',api.flowArrowColor(eA.I)==='#0f172a');
  S.currentColors=true;
  /* 逐根导线测量位移：每根导线按自身电流对应的速度移动（对数映射） */
  const measureMoves=(dt)=>{
    for(const k in S.flowPhases) delete S.flowPhases[k];
    const before=S.wires.map(w=>api.flowArrowPoints(w));
    api.drawFlowArrows(dt);
    const after=S.wires.map(w=>api.flowArrowPoints(w));
    let moved=0,bad=0,maxErr=0;
    S.wires.forEach((w,i)=>{
      const e=S.net.wireEls.get(w.id); if(!e) return;
      const sp=api.flowSpeed(e.I); if(!(sp>0)) return;
      const L=Math.hypot(api.refPos(w.b).x-api.refPos(w.a).x,api.refPos(w.b).y-api.refPos(w.a).y)*S.zoom;
      if(L<28) return;
      const exp=sp*dt;
      for(const p0 of before[i]){
        if(p0.static) continue;
        const cand=after[i].filter(p=>!p.static&&Math.abs((p.x-p0.x)*p0.uy-(p.y-p0.y)*p0.ux)<1e-6&&(p.x-p0.x)*p0.ux+(p.y-p0.y)*p0.uy>0)
          .sort((u,v)=>Math.abs(Math.hypot(u.x-p0.x,u.y-p0.y)*S.zoom-exp)-Math.abs(Math.hypot(v.x-p0.x,v.y-p0.y)*S.zoom-exp));
        if(!cand.length) continue;
        moved++; const err=Math.abs(Math.hypot(cand[0].x-p0.x,cand[0].y-p0.y)*S.zoom-exp);
        if(err>maxErr) maxErr=err; if(err>0.01) bad++;
      }
    });
    return {moved,bad,maxErr};
  };
  {
    const mv=measureMoves(0.1);
    ok('串联电路（各导线电流相同）：箭头按该电流对应的速度移动',
       mv.moved>0&&mv.bad===0,mv.moved+' 个箭头，最大误差 '+mv.maxErr.toFixed(4)+' px');
  }
  {
    api.loadPreset('divider'); run(4);
    const speeds=S.wires.map(w=>api.flowSpeed(S.net.wireEls.get(w.id).I));
    ok('同一电路里电流不同的导线，箭头速度不同',
       Math.max(...speeds)-Math.min(...speeds)>5,
       speeds.map(v=>v.toFixed(1)).join(' / ')+' px/s');
    const mv=measureMoves(0.05);
    ok('各导线箭头按各自电流对应的速度移动（不再等速）',
       mv.moved>0&&mv.bad===0,mv.moved+' 个箭头，最大误差 '+mv.maxErr.toFixed(4)+' px');
  }
  /* 手动倍率：增大后大电流之间的色相差 / 速度比被拉开，且不会因为封顶变成同一色 */
  {
    api.loadPreset('series'); run(4);
    const Ihi=0.1, Ilo=1e-3;
    const hiHue1=api.currentHue(Ihi), loHue1=api.currentHue(Ilo);
    const hiSp1=api.flowSpeed(Ihi), loSp1=api.flowSpeed(Ilo);
    S.flowColorGain=2; const hiHue2=api.currentHue(Ihi), loHue2=api.currentHue(Ilo); S.flowColorGain=1;
    S.flowSpeedGain=2; const hiSp2=api.flowSpeed(Ihi), loSp2=api.flowSpeed(Ilo); S.flowSpeedGain=1;
    ok('调大颜色倍率后：不同电流的色相差明显变大（颜色变化更快）',
       loHue2>hiHue2&&(loHue2-hiHue2)>(loHue1-hiHue1)*1.2,
       '0.1A '+hiHue1.toFixed(1)+'°→'+hiHue2.toFixed(1)+'°，1mA '+loHue1.toFixed(1)+'°→'+loHue2.toFixed(1)+'°');
    ok('调大速度倍率后：不同电流的速度比明显变大（速度变化更快）',
       hiSp2<hiSp1&&loSp2<loSp1&&(hiSp2/loSp2)>(hiSp1/loSp1)*1.25,
       '0.1A '+hiSp1.toFixed(1)+'→'+hiSp2.toFixed(1)+' px/s，1mA '+loSp1.toFixed(1)+'→'+loSp2.toFixed(1)+' px/s，'
       +'速度比 '+(hiSp1/loSp1).toFixed(2)+'→'+(hiSp2/loSp2).toFixed(2));
    S.flowColorGain=0.5;
    ok('调小颜色倍率后：不同电流的色相差变小',
       (api.currentHue(Ilo)-api.currentHue(Ihi))<(loHue1-hiHue1)*0.8,
       '色相差 '+(loHue1-hiHue1).toFixed(1)+'°→'+(api.currentHue(Ilo)-api.currentHue(Ihi)).toFixed(1)+'°');
    S.flowColorGain=1;
    const I=Ihi, hue1=hiHue1, sp1=hiSp1;
    getEl('flowColorGain')._L.input[0]({target:{value:'2'}});
    ok('拖动「颜色变化快慢」滑块：倍率变为 2.0，标签与图例同步更新',
       Math.abs(S.flowColorGain-2)<1e-9&&getEl('flowColorVal').textContent==='×2.0'
       &&getEl('currentLegend').innerHTML.includes('颜色 ×2.0'));
    getEl('flowSpeedGain')._L.input[0]({target:{value:'2.5'}});
    ok('拖动「箭头速度变化」滑块：倍率变为 2.5，标签与图例同步更新',
       Math.abs(S.flowSpeedGain-2.5)<1e-9&&getEl('flowSpeedVal').textContent==='×2.5'
       &&getEl('currentLegend').innerHTML.includes('箭头速度 ×2.5'));
    getEl('flowSpeedGain')._L.input[0]({target:{value:'99'}});
    const hiSp=S.flowSpeedGain;
    getEl('flowColorGain')._L.input[0]({target:{value:'0.01'}});
    const loCol=S.flowColorGain;
    ok('滑块超出范围时夹到 0.3 ~ 3.0',Math.abs(hiSp-3)<1e-9&&Math.abs(loCol-0.3)<1e-9,'速度 '+hiSp+' 颜色 '+loCol);
    getEl('flowColorGain')._L.input[0]({target:{value:'1'}});
    getEl('flowSpeedGain')._L.input[0]({target:{value:'1'}});
    ok('倍率恢复 ×1.0 后映射回到默认值',Math.abs(api.currentHue(I)-hue1)<1e-9&&Math.abs(api.flowSpeed(I)-sp1)<1e-9);
    S.flowColorGain=3; S.flowSpeedGain=3;
    ok('倍率再大也封顶在 1 A / 100 nA 对应值，低于 100 nA 仍不显示',
       api.currentHue(1)===0&&api.currentHue(1e-7)===205&&api.flowSpeed(1)===140&&api.flowSpeed(9e-8)===0);
    ok('倍率 ×3 时不同大小的电流仍能区分（不会因为封顶全变成同一色）',
       api.currentHue(0.6)!==api.currentHue(0.1)&&api.currentHue(0.1)!==api.currentHue(0.01)
       &&api.flowSpeed(0.6)!==api.flowSpeed(0.1)&&api.flowSpeed(0.1)!==api.flowSpeed(0.01),
       '0.6A/0.1A/0.01A 色相 '+[0.6,0.1,0.01].map(a=>api.currentHue(a).toFixed(0)+'°').join(' / ')
       +'，速度 '+[0.6,0.1,0.01].map(a=>api.flowSpeed(a).toFixed(0)).join(' / ')+' px/s');
    S.flowColorGain=1; S.flowSpeedGain=1;
  }
  /* 电流反向：电源极性整体翻转，每根导线电流都变号、几何不变，箭头应全部反向。
     不能只对调单根导线的 a/b：几何取反和电流取反互相抵消，屏幕方向不变，测不出翻转 */
  api.loadPreset('series'); run(4);
  { const dirs=S.wires.map(w=>{ const e=S.net.wireEls.get(w.id),a=api.refPos(w.a),b=api.refPos(w.b);
      return e.I>=0?{x:b.x-a.x,y:b.y-a.y}:{x:a.x-b.x,y:a.y-b.y}; });
    const Is=S.wires.map(w=>S.net.wireEls.get(w.id).I);
    const srcC=S.comps.find(c=>c.type==='source'); srcC.V=-srcC.V; api.markDirty(); run(4);
    let flipped=0,total=0,signOK=true;
    S.wires.forEach((w,i)=>{ const e=S.net.wireEls.get(w.id),pts=api.flowArrowPoints(w);
      signOK=signOK&&e.I*Is[i]<0;
      if(!pts.length) return; total++;
      if(pts.every(p=>p.ux*dirs[i].x+p.uy*dirs[i].y<0)) flipped++; });
    ok('电流反向后箭头朝向跟着翻转',signOK&&total>0&&flipped===total,
       flipped+'/'+total+' 根导线箭头反向'); }
  /* 小于 100 nA 不画箭头 */
  api.loadPreset('latch'); run(4);
  ok('电流小于 100 nA 的导线不画箭头',
     S.wires.every(w=>Math.abs(S.net.wireEls.get(w.id).I)>=1e-7||api.flowArrowPoints(w).length===0));
  /* 很短的导线只画一个静止箭头。
     坐标吸附到 20px 网格，直接摆元件凑不出 <28 屏幕像素的导线；
     先正常接线，再把连接点挪到相距 10 世界像素（拖动连接点本来就不吸附网格） */
  S.comps=[]; S.wires=[]; S.points=[]; S.sig=''; S.sel=null;
  const V=api.addComp('source',300,200,0,{V:6}), R=api.addComp('resistor',600,200,0,{R:60});
  const j1=api.addPoint(440,200), j2=api.addPoint(480,200);
  api.addWire({t:'term',c:V.id,i:0},{t:'pt',p:j1.id});
  api.addWire({t:'pt',p:j1.id},{t:'pt',p:j2.id});
  api.addWire({t:'pt',p:j2.id},{t:'term',c:R.id,i:0});
  api.addWire({t:'term',c:R.id,i:1},{t:'term',c:V.id,i:1});
  j2.x=450;                     /* 中间导线只剩 10 世界像素 */
  api.markDirty(); run(4);
  const wS=S.wires.find(w=>{ const a=api.refPos(w.a),b=api.refPos(w.b); return Math.hypot(b.x-a.x,b.y-a.y)*S.zoom<28; });
  const ps=wS?api.flowArrowPoints(wS):[];
  ok('很短的导线只画一个静止箭头',!!wS&&ps.length===1&&ps[0].static===true,
     wS?('屏幕长 '+(Math.hypot(api.refPos(wS.b).x-api.refPos(wS.a).x,api.refPos(wS.b).y-api.refPos(wS.a).y)*S.zoom).toFixed(1)+'px'):'未找到短导线');
  /* 开关：关掉后不画、相位冻结；打开后恢复 */
  api.loadPreset('series'); run(4);
  const btn=getEl('tgMotion');
  btn.onclick();
  const ph0=JSON.stringify(S.flowPhases); api.drawFlowArrows(1);
  ok('关闭「流动效果」后不再画箭头且相位冻结',
     S.flowOn===false&&S.wires.every(w=>api.flowArrowPoints(w).length===0)&&JSON.stringify(S.flowPhases)===ph0);
  btn.onclick();
  ok('重新打开「流动效果」恢复箭头',S.flowOn===true&&api.flowArrowPoints(S.wires[0]).length>0);
  ok('箭头只画在外部导线上，元件内部不显示',
     !html.includes('flowPath(')&&/function drawFlowArrows[\s\S]*?for\(const w of S\.wires\)\{/.test(html));
  api.loadPreset('series'); run(2);
}

console.log('M. 元件一键放大 / 缩小（选择模式与框选模式）');
{
  const key=k=>winL.keydown[0]({key:k,target:{tagName:'CANVAS'},preventDefault(){}});
  const RP=()=>S.comps.find(c=>c.type==='rheostat');
  api.loadPreset('series'); run(4); api.setTool('select'); S.sel=null;
  ok('新元件默认大小 100%',S.comps.every(c=>api.compSize(c)===1&&c.sz===1));
  S.sel={kind:'comp',id:RP().id};
  const rpId=RP().id;
  const rp0=api.termPos(RP(),0), box0=api.compBox(RP());
  const vn0=Array.from(S.res.vn), cur0=S.net.paths.map(p=>Number(p.el[p.pick])||0);
  const n=api.resizeSel(1); run(3);
  const rp=RP(), rp1=api.termPos(rp,0), box1=api.compBox(rp);
  ok('选择模式：只放大选中的那个元件（+10%），其他元件不变',
     n===1&&Math.abs(api.compSize(rp)-1.1)<1e-9&&S.comps.filter(c=>c.id!==rpId).every(c=>api.compSize(c)===1),
     'sz='+api.compSize(rp));
  ok('放大后引脚位置和包围盒按同一倍率外扩',
     Math.abs((rp1.x-rp.x)-(rp0.x-rp.x)*1.1)<1e-6&&Math.abs((rp1.y-rp.y)-(rp0.y-rp.y)*1.1)<1e-6
     &&Math.abs((box1.x1-rp.x)-(box0.x1-rp.x)*1.1)<1e-6&&Math.abs((box1.y0-rp.y)-(box0.y0-rp.y)*1.1)<1e-6,
     '引脚 ('+(rp0.x-rp.x)+','+(rp0.y-rp.y)+') → ('+(rp1.x-rp.x).toFixed(1)+','+(rp1.y-rp.y).toFixed(1)+')');
  ok('放大后点新的引脚位置能命中这个引脚',(()=>{ const h=api.hitTest({x:rp1.x,y:rp1.y}); return !!h&&h.kind==='term'&&h.c.id===rpId; })());
  ok('放大后元件本体的命中范围跟着变大',(()=>{ const h=api.hitTest({x:rp.x+42,y:rp.y}); return !!h&&h.kind==='comp'&&h.c.id===rpId; })());
  ok('放大不改变电路参数：各节点电位与支路电流逐位相同',
     vn0.length===S.res.vn.length&&vn0.every((v,i)=>Math.abs(v-S.res.vn[i])<1e-9)
     &&cur0.every((v,i)=>Math.abs(v-(Number(S.net.paths[i].el[S.net.paths[i].pick])||0))<1e-9));
  ok('放大后导线端点跟着引脚走',(()=>{ const w=S.wires.find(w=>(w.a.t==='term'&&w.a.c===rpId)||(w.b.t==='term'&&w.b.c===rpId)); if(!w) return false;
      const ref=w.a.t==='term'&&w.a.c===rpId?w.a:w.b; const p=api.refPos(ref), t=api.termPos(rp,ref.i);
      return Math.abs(p.x-t.x)<1e-9&&Math.abs(p.y-t.y)<1e-9; })());
  api.undo(); run(3);
  ok('撤销后元件大小恢复 100%',api.compSize(RP())===1&&api.compSize(api.compById(rpId))===1);
  /* 选择模式未选中任何元件 = 全部元件一起放大 / 缩小 */
  S.sel=null; api.resizeSel(1);
  ok('选择模式没有选中元件时：全部元件一起放大',S.comps.every(c=>Math.abs(api.compSize(c)-1.1)<1e-9));
  api.resizeSel(-1);
  ok('再缩小一次回到 100%',S.comps.every(c=>Math.abs(api.compSize(c)-1)<1e-9));
  /* 框选模式：只作用于框里的元件 */
  api.setTool('box');
  S.multi={comps:[RP().id],points:[],wires:[]};
  api.resizeSel(1);
  ok('框选模式：只放大框里的元件',Math.abs(api.compSize(RP())-1.1)<1e-9&&S.comps.filter(c=>c.id!==rpId).every(c=>api.compSize(c)===1));
  api.multiClear();
  api.resizeSel(-1);
  ok('框选模式没有框到元件时：全部元件一起缩小',
     Math.abs(api.compSize(RP())-1)<1e-9&&S.comps.filter(c=>c.id!==rpId).every(c=>Math.abs(api.compSize(c)-0.9)<1e-9));
  /* 工具面板按钮 + 右侧面板按钮 + 键盘 + / − */
  api.setTool('select'); S.sel={kind:'comp',id:rpId};
  getEl('btnCompBig').onclick();
  ok('工具栏「放大元件 ＋」按钮：选中元件放大',Math.abs(api.compSize(RP())-1.1)<1e-9);
  getEl('btnCompShrink').onclick();
  ok('工具栏「缩小元件 －」按钮：选中元件缩小',Math.abs(api.compSize(RP())-1)<1e-9);
  key('+'); ok('键盘 + 键放大选中元件',Math.abs(api.compSize(RP())-1.1)<1e-9);
  key('-'); ok('键盘 − 键缩小选中元件',Math.abs(api.compSize(RP())-1)<1e-9);
  api.renderProp();
  getEl('pBig')._L.click[0]();
  ok('属性面板「放大元件 ＋」按钮生效',Math.abs(api.compSize(RP())-1.1)<1e-9);
  getEl('pSmall')._L.click[0]();
  ok('属性面板「缩小元件 －」按钮生效',Math.abs(api.compSize(RP())-1)<1e-9);
  api.setTool('box'); S.multi={comps:[rpId],points:[],wires:[]}; api.renderProp();
  getEl('mBig')._L.click[0]();
  ok('框选面板「放大元件 ＋」按钮生效',Math.abs(api.compSize(RP())-1.1)<1e-9);
  api.renderProp(); getEl('mSmall')._L.click[0]();
  ok('框选面板「缩小元件 －」按钮生效',Math.abs(api.compSize(RP())-1)<1e-9);
  api.setTool('select'); S.sel={kind:'comp',id:rpId};
  for(let i=0;i<40;i++) api.resizeSel(1);
  ok('放大有上限（250%）',api.compSize(RP())===api.COMP_SIZE_MAX&&api.compSize(RP())===2.5);
  for(let i=0;i<60;i++) api.resizeSel(-1);
  ok('缩小有下限（50%）',api.compSize(RP())===api.COMP_SIZE_MIN&&api.compSize(RP())===0.5);
  api.loadPreset('series'); run(3);
  /* 模板：大小倍率能存能读，坏值被清洗 */
  { const rp2=S.comps.find(c=>c.type==='rheostat'); rp2.sz=1.5;
    const pack=api.tplPack('大小测试');
    ok('模板打包保留元件大小',pack.comps.find(c=>c.id===rp2.id).sz===1.5);
    const tpl=api.tplParse(JSON.stringify(pack));
    ok('模板读回保留元件大小',tpl.ok&&tpl.tpl.comps.find(c=>c.id===rp2.id).sz===1.5);
    const bad=JSON.parse(JSON.stringify(pack));
    bad.comps[0].sz='big'; bad.comps[1].sz=99; bad.comps[2].sz=0.01;
    const tpl2=api.tplParse(JSON.stringify(bad));
    ok('模板里写坏的大小被回退 / 夹到 50%~250%',
       tpl2.ok&&tpl2.tpl.comps[0].sz===1&&tpl2.tpl.comps[1].sz===2.5&&tpl2.tpl.comps[2].sz===0.5,
       tpl2.ok?(tpl2.tpl.comps[0].sz+' / '+tpl2.tpl.comps[1].sz+' / '+tpl2.tpl.comps[2].sz):tpl2.err);
  }
  api.loadPreset('series'); run(2);
}

console.log('N. 统一标签：小箭头指向目标 + 可拖动');
{
  const cvEl3=getEl('cv');
  const upW=()=>cvEl3._L.pointerup[0]({});
  const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  api.loadPreset('latch'); run(4);
  const kinds=ls=>ls.reduce((m,L)=>{ m[L.kind]=(m[L.kind]||0)+1; return m; },{});
  let ls=api.labelList();
  const nBjt=S.comps.filter(c=>c.type==='npn'||c.type==='pnp').length;
  ok('每个元件一个名称标签、每只三极管一个状态标签、每个等电位组一个电位标签',
     ls.filter(L=>L.kind==='comp').length===S.comps.length&&ls.filter(L=>L.kind==='region').length===nBjt
     &&ls.filter(L=>L.kind==='v').length===S.net.nGroups,
     JSON.stringify(kinds(ls)));
  ok('所有标签样式统一：同样的白底 + 边框 + 文字，并且都指向一个目标（ax/ay）',
     ls.every(L=>typeof L.text==='string'&&L.text&&typeof L.stroke==='string'&&typeof L.fg==='string'
        &&isFinite(L.ax)&&isFinite(L.ay)) && html.includes("ctx.fillStyle='rgba(255,255,255,.95)'"));
  ok('标签带小箭头指向目标',html.includes('arrowHead(ctx,tip[0],tip[1],ux,uy,7*k)'));
  /* 电流标签与电压标签同一套画法 */
  api.loadPreset('series'); run(3);
  S.showI=true; run(2);
  ls=api.labelList();
  const nI=ls.filter(L=>L.kind==='i').length;
  ok('打开「导线电流」后，每根通电导线有一个电流标签，样式与电位标签相同',
     nI===S.wires.length&&ls.filter(L=>L.kind==='i').every(L=>L.stroke==='#0f172a'&&L.fg==='#0f172a'&&/^I = /.test(L.text)),
     '电流标签 '+nI+' 个，电位标签 '+ls.filter(L=>L.kind==='v').length+' 个');
  S.showI=false; run(2);
  ok('关闭「导线电流」后不再画电流标签',api.labelList().every(L=>L.kind!=='i'));
  api.loadPreset('latch'); run(3);
  ls=api.labelList();
  /* 探针也用同一套标签 */
  { const t0=api.termPos(S.comps.find(c=>c.type==='npn'),1);
    S.probes=[{ref:{t:'term',c:S.comps.find(c=>c.type==='npn').id,i:1}},{wire:S.wires[0].id}];
    run(2); ls=api.labelList();
    ok('探针读数也用同一套带箭头的标签',
       ls.some(L=>L.key==='q:c'+S.comps.find(c=>c.type==='npn').id+'#1'&&/^电位 /.test(L.text))
       &&ls.some(L=>L.key==='q:w'+S.wires[0].id&&/^电流 /.test(L.text)));
    S.probes=[]; run(2); }
  /* 自动排版：不压住目标、不互相重叠 */
  const laid=api.layoutLabels(api.labelList());
  const has=(L,x,y)=>x>=L.x&&x<=L.x+L.w&&y>=L.y&&y<=L.y+L.h;
  ok('自动排版后标签不会盖住自己指向的目标',laid.every(L=>!has(L,L.ax,L.ay)));
  let pairs=0; for(let i=0;i<laid.length;i++) for(let j=i+1;j<laid.length;j++) if(overlap(laid[i],laid[j])) pairs++;
  ok('自动排版后标签之间互不重叠',pairs===0,'标签 '+laid.length+' 个，重叠 '+pairs+' 对');
  ok('画完一帧后记录了标签矩形，可以命中',S.labelRects.length===laid.length
     &&api.labelAt({x:laid[0].x+laid[0].w/2,y:laid[0].y+laid[0].h/2})===S.labelRects[0]);
  /* 拖动标签：朝远离目标的方向拖，标签不会盖住目标 */
  const L0=laid.find(L=>L.kind==='v');
  const x0=L0.x, y0=L0.y;
  const vx=L0.x+L0.w/2-L0.ax, vy=L0.y+L0.h/2-L0.ay, vl=Math.hypot(vx,vy)||1;
  const ddx=Math.round(vx/vl*40), ddy=Math.round(vy/vl*30);
  S.sel=null; S.wiring=null;
  downW(L0.x+L0.w/2,L0.y+L0.h/2);
  ok('按在标签上 = 开始拖动标签（不会触发接线或选中）',!!S.drag&&S.drag.kind==='label'&&!S.wiring&&S.sel===null);
  moveW(L0.x+L0.w/2+ddx,L0.y+L0.h/2+ddy); upW(); run(2);
  const L1=S.labelRects.find(L=>L.key===L0.key);
  ok('拖动后标签跟着移动，偏移被记住',!!L1&&Math.abs(L1.x-x0-ddx)<1e-6&&Math.abs(L1.y-y0-ddy)<1e-6
     &&!!S.labelOff[L0.key]&&Math.abs(S.labelOff[L0.key].dx-(L1.x-L1.ax))<1e-6,
     L1?('('+x0.toFixed(0)+','+y0.toFixed(0)+') → ('+L1.x.toFixed(0)+','+L1.y.toFixed(0)+')'):'标签丢了');
  ok('拖动后箭头仍然指向原来的节点',!!L1&&!has(L1,L1.ax,L1.ay)&&Math.abs(L1.ax-L0.ax)<1e-9&&Math.abs(L1.ay-L0.ay)<1e-9,
     L1?('标签 ('+L1.x.toFixed(0)+','+L1.y.toFixed(0)+','+L1.w.toFixed(0)+'×'+L1.h+') 目标 ('+L1.ax.toFixed(0)+','+L1.ay.toFixed(0)+') 原目标 ('+L0.ax.toFixed(0)+','+L0.ay.toFixed(0)+')'):'无');
  /* 右键点在标签上 = 隐藏这个标签（不会误删元件） */
  { const n=S.comps.length; downW(L1.x+L1.w/2,L1.y+L1.h/2,2); run(2);
    ok('右键点在标签上：只隐藏这个标签，不会误删元件',
       S.comps.length===n&&S.labelHidden[L1.key]===true
       &&api.labelList().every(L=>L.key!==L1.key)&&!S.labelRects.some(L=>L.key===L1.key)
       &&getEl('btnLabelShow').textContent==='恢复被隐藏的标签（1 个）');
    { const hit=api.labelAt({x:L1.x+L1.w/2,y:L1.y+L1.h/2});
      ok('被隐藏的标签不再响应拖动（原位置命中不到它）',!hit||hit.key!==L1.key); }
    getEl('btnLabelShow').onclick(); run(2);
    ok('点「恢复被隐藏的标签」后全部回来',
       Object.keys(S.labelHidden).length===0&&S.labelRects.some(L=>L.key===L1.key)
       &&getEl('btnLabelShow').textContent==='没有被隐藏的标签'&&getEl('btnLabelShow').disabled===true); }
  /* 元件移动时标签跟着走 */
  { const c=api.compById(Number(laid.find(L=>L.kind==='comp').key.slice(1)));
    const before=S.labelRects.find(L=>L.key==='c'+c.id);
    const bx=before.x-c.x, by=before.y-c.y;
    c.x+=40; c.y+=20; api.markDirty(); run(2);
    const after=S.labelRects.find(L=>L.key==='c'+c.id);
    ok('元件移动后，名称标签保持相对位置跟着走',!!after&&Math.abs(after.x-c.x-bx)<1e-6&&Math.abs(after.y-c.y-by)<1e-6);
    api.undo(); run(2); }
  /* 整体显示 / 隐藏 */
  { const all=api.labelList().length;
    getEl('tgLabel').onclick(); run(2);
    ok('关掉「显示标签」后一个标签都不画，也命中不到',
       S.labelOn===false&&api.labelList().length===0&&S.labelRects.length===0&&api.labelAt({x:0,y:0})===null);
    getEl('tgLabel').onclick(); run(2);
    ok('重新打开「显示标签」后全部恢复',S.labelOn===true&&api.labelList().length===all&&S.labelRects.length===all);
    getEl('tgLabelComps').onclick(); run(2);
    const ls2=api.labelList();
    ok('关掉「元件名称与状态」后只剩电位 / 电流 / 探针标签',
       S.labelComps===false&&ls2.length>0&&ls2.every(L=>L.kind!=='comp'&&L.kind!=='region'));
    getEl('tgLabelComps').onclick(); run(2);
    ok('重新打开后名称与状态标签回来',S.labelComps===true&&api.labelList().length===all); }
  /* 放大 / 缩小标签 */
  { const h0=S.labelRects[0].h;
    getEl('btnLabelBig').onclick(); getEl('btnLabelBig').onclick(); run(2);
    const big=S.labelRects[0];
    ok('「放大标签 ＋」：每点一次 +10%，标签变高变宽，数值同步',
       Math.abs(S.labelScale-1.2)<1e-9&&Math.abs(big.h-api.LABEL_H*api.labelK())<1e-9&&big.h>h0
       &&getEl('labelSizeVal').textContent==='120%');
    let pairs=0; const ls3=S.labelRects;
    for(let i=0;i<ls3.length;i++) for(let j=i+1;j<ls3.length;j++) if(overlap(ls3[i],ls3[j])) pairs++;
    ok('放大后自动重新排版，标签之间仍然互不重叠',pairs===0,'标签 '+ls3.length+' 个，重叠 '+pairs+' 对');
    getEl('btnLabelSmall').onclick(); run(2);
    ok('「缩小标签 －」：每点一次 −10%',Math.abs(S.labelScale-1.1)<1e-9&&getEl('labelSizeVal').textContent==='110%');
    for(let i=0;i<30;i++) getEl('btnLabelBig').onclick();
    ok('标签放大有上限（200%）',S.labelScale===api.LABEL_SCALE_MAX&&S.labelScale===2&&getEl('labelSizeVal').textContent==='200%');
    for(let i=0;i<60;i++) getEl('btnLabelSmall').onclick();
    ok('标签缩小有下限（60%）',S.labelScale===api.LABEL_SCALE_MIN&&S.labelScale===0.6&&getEl('labelSizeVal').textContent==='60%');
    for(let i=0;i<4;i++) getEl('btnLabelBig').onclick();
    ok('调回 100%',S.labelScale===1&&getEl('labelSizeVal').textContent==='100%'); }
  ok('换电路后清掉拖动记录和隐藏记录',
     (api.hideLabel('c'+S.comps[0].id),api.loadPreset('series'),run(2),
      Object.keys(S.labelOff).length===0&&Object.keys(S.labelHidden).length===0&&S.labelRects.length>0));
  api.loadPreset('series'); run(2);
}

console.log('O. 严谨性与易用性优化');
{
  const cvEl4=getEl('cv');
  const T=(c,i)=>({t:'term',c:c.id,i});
  const blank=()=>{ S.comps=[];S.wires=[];S.points=[];S.sig='';S.sel=null;S.wiring=null;S.multi={comps:[],points:[],wires:[]}; };
  /* 1) 读数阈值与箭头 / 配色一致，格式不再误导 */
  ok('低于 100 nA 的电流读数显示「< 0.1 μA」，不再把漏电流当真实电流',
     api.fmtI(1.5e-9)==='< 0.1 μA'&&api.fmtI(5e-8)==='< 0.1 μA'&&api.fmtI(0)==='< 0.1 μA'
     &&api.fmtI(2.66e-7)==='266 nA'&&api.fmtI(0.0123)==='12.30 mA');
  ok('阻值 / 电流格式不再四舍五入误导，并自动换算单位',
     api.fmtR(0.05)==='0.05 Ω'&&api.fmtR(100.5)==='100.5 Ω'&&api.fmtR(2200)==='2.2 kΩ'&&api.fmtR(470)==='470 Ω'
     &&api.fmtI(6000)==='6.00 kA'&&api.fmtI(1.2345)==='1.23 A');
  /* 2) 短接警告 */
  { blank();
    const E=api.addComp('source',200,200,0,{V:6}); api.addWire(T(E,0),T(E,1)); api.markDirty(); run(4);
    const w=api.circuitWarn();
    ok('电源被短接时给出警告',!!w&&w.includes('短接')&&w.includes('6.00 kA'),w||'无'); }
  /* 3) 二极管状态按极性判断 */
  { blank();
    const E=api.addComp('source',200,200,0,{V:0.3}), D=api.addComp('diode',400,200,0,{});
    api.addWire(T(E,0),T(D,0)); api.addWire(T(D,1),T(E,1)); api.markDirty(); run(6);
    const m=api.compMeas(D), st=m.find(r=>r[0]==='导通状态');
    ok('二极管微弱正向偏置时不再写「反向截止」',!!st&&st[1]==='正向偏置（电流很小）',st?st[1]:'无');
    E.V=-0.3; api.markDirty(); run(6);
    const st2=api.compMeas(D).find(r=>r[0]==='导通状态');
    ok('反向偏置才写「反向截止」',!!st2&&st2[1]==='反向截止',st2?st2[1]:'无'); }
  /* 4) 电流方向用文字说清楚 */
  { api.loadPreset('series'); run(4);
    const R=S.comps.find(c=>c.type==='resistor'); const m=api.compMeas(R);
    const dir=m.find(r=>r[0]==='电流方向');
    ok('两端元件的读数带「电流方向」（按屏幕位置描述）',!!dir&&/从(左|右|上|下)向(左|右|上|下)/.test(dir[1]),dir?dir[1]:'无');
    const src=S.comps.find(c=>c.type==='source'); const d2=api.compMeas(src).find(r=>r[0]==='电流方向');
    ok('电源读数说明电流从正极流出',!!d2&&d2[1].includes('从正极流出'),d2?d2[1]:'无'); }
  /* 5) 继电器回差 + 明确的跳变提示 */
  { const mk=(Rs,Rl)=>{ blank();
      const E=api.addComp('source',200,200,0,{V:6});
      const K=api.addComp('relay',400,200,0,{Rcoil:100,Ith:30});
      const R1=api.addComp('resistor',600,100,0,{R:Rs}), R2=api.addComp('resistor',600,300,0,{R:Rl});
      api.addWire(T(E,0),T(R1,0)); api.addWire(T(R1,1),T(K,0)); api.addWire(T(K,1),T(E,1));   // 电源 → 限流电阻 → 线圈 → 负极
      api.addWire(T(R1,1),T(K,2)); api.addWire(T(K,3),T(R2,0)); api.addWire(T(R2,1),T(E,1)); // 触点闭合时把 R2 并到线圈两端，把线圈电压拉低
      return api.buildNet(S.comps,S.wires,S.points); };
    const netA=mk(50,60); const resA=api.simulate(netA,{steady:true}); const elA=netA.elems.find(e=>e.kind==='relay');
    ok('继电器有回差：吸合后线圈电流降到吸合电流以下、释放电流以上时保持吸合',
       resA.ok&&elA.state===true&&elA.Icoil*1e3<30&&elA.Icoil*1e3>30*api.RELAY_RELEASE_RATIO,
       '线圈电流 '+(elA.Icoil*1e3).toFixed(1)+' mA，吸合 30 mA，释放 '+(30*api.RELAY_RELEASE_RATIO).toFixed(0)+' mA');
    blank();
    const E=api.addComp('source',200,200,0,{V:6}), K=api.addComp('relay',400,200,0,{Rcoil:100,Ith:30}), R1=api.addComp('resistor',600,200,0,{R:50});
    api.addWire(T(E,0),T(R1,0)); api.addWire(T(R1,1),T(K,0)); api.addWire(T(K,1),T(E,1));
    api.addWire(T(K,0),T(K,2)); api.addWire(T(K,3),T(K,1));       // 触点并联在线圈两端：吸合后线圈被短接
    const netB=api.buildNet(S.comps,S.wires,S.points); const resB=api.simulate(netB,{steady:true});
    ok('继电器来回跳变时给出能看懂的提示（不再是「迭代未收敛」）',
       !resB.ok&&resB.err.includes('继电器')&&resB.err.includes('吸合'),resB.err); }
  /* 6) 改电路不清空电容 */
  { api.loadPreset('rc'); run(6);
    const cap=S.comps.find(c=>c.type==='cap'), sw=S.comps.find(c=>c.type==='switch');
    const U=()=>{ const e=S.net.paths.find(p=>p.comp===cap.id).el; return S.res.vn[e.n1]-S.res.vn[e.n2]; };
    sw.closed=true; api.markDirty(); run(60,16);
    const u1=U();
    api.addComp('resistor',800,400,0,{R:100}); api.markDirty(); run(3);
    const u2=U();
    ok('在电路里加一个不相干的元件，已充电的电容电压保持连续',Math.abs(u2-u1)<0.02,
       u1.toFixed(3)+' V → '+u2.toFixed(3)+' V'); }
  /* 7) 节点字母稳定 */
  { blank();
    const E=api.addComp('source',200,200,0,{V:6});
    const A1=api.addComp('resistor',400,100,0,{R:100}), A2=api.addComp('resistor',400,300,0,{R:100});
    const B1=api.addComp('resistor',700,100,0,{R:100}), B2=api.addComp('resistor',700,300,0,{R:100});
    api.addWire(T(E,0),T(A1,0)); api.addWire(T(A1,1),T(A2,0)); api.addWire(T(A2,1),T(E,1));
    api.addWire(T(E,0),T(B1,0)); api.addWire(T(B1,1),T(B2,0)); api.addWire(T(B2,1),T(E,1));
    api.markDirty(); run(4);
    const before=S.net.names.slice();
    const mid2=before.indexOf('C');
    const del=new Set([A1.id,A2.id]);
    S.comps=S.comps.filter(c=>!del.has(c.id));
    S.wires=S.wires.filter(w=>!(del.has(w.a.c)||del.has(w.b.c)));
    api.markDirty(); run(4);
    ok('删掉一条支路后，其余节点的字母不变',mid2>=0&&S.net.names.includes(before[mid2]),
       before.join(',')+' → '+S.net.names.join(',')); }
  /* 8) 参数上限 */
  { blank();
    const E=api.addComp('source',200,200,0,{V:6}); api.markDirty(); run(3);
    const pack=api.tplPack('上限测试'); pack.comps[0].V=1e9; pack.comps[0].name='V1';
    const tpl=api.tplParse(JSON.stringify(pack));
    ok('模板里离谱的参数被夹到允许范围（电动势 ≤ 100 V）',tpl.ok&&tpl.tpl.comps[0].V===100,tpl.ok?('V='+tpl.tpl.comps[0].V):tpl.err); }
  /* 9) 探针工具下标签不拦截点击 */
  { api.loadPreset('series'); run(4);
    const L=S.labelRects[0];
    api.setTool('probe'); downW(L.x+L.w/2,L.y+L.h/2);
    ok('探针工具下按在标签上不会变成拖标签',!S.drag||S.drag.kind!=='label');
    api.setTool('select'); }
  /* 10) 选中导线 / 连接点时按 +/− 不再缩放全部元件 */
  { api.loadPreset('series'); run(4); api.setTool('select');
    S.sel={kind:'wire',id:S.wires[0].id};
    const n=api.resizeSel(1);
    ok('选中导线时按 +/− 不缩放元件',n===0&&S.comps.every(c=>api.compSize(c)===1));
    S.sel=null; }
  /* 11) 标签布局随模板保存 */
  { api.loadPreset('series'); run(4);
    const L=S.labelRects[0]; S.labelOff[L.key]={dx:33,dy:-21}; api.hideLabel('c'+S.comps[0].id); api.setLabelScale(1.4);
    const pack=api.tplPack('标签测试'); const tpl=api.tplParse(JSON.stringify(pack));
    api.loadPreset('divider'); run(3);
    const pack2=api.tplPack('别的'); api.tplApply(tpl.tpl); run(3);
    ok('模板保存并恢复标签的位置、隐藏和大小',
       tpl.ok&&S.labelOff[L.key]&&S.labelOff[L.key].dx===33&&S.labelHidden['c'+S.comps[0].id]===true
       &&S.labelScale===1.4&&getEl('labelSizeVal').textContent==='140%'); }
  /* 12) 曲线缓存键只看电学内容 */
  { api.loadPreset('series'); run(4);
    const s0=api.elecSig();
    S.comps[0].x+=40; S.probes=[{wire:S.wires[0].id}]; api.markDirty(); run(3);
    const s1=api.elecSig();
    S.comps.find(c=>c.type==='resistor').R=220; api.markDirty(); run(3);
    ok('拖动元件 / 加探针不触发曲线重算，改参数才触发',s0===s1&&api.elecSig()!==s1); }
  /* 13) 电容稳定后不再每帧求解 */
  { api.loadPreset('rc'); run(4);
    const sw=S.comps.find(c=>c.type==='switch'); sw.closed=true; api.markDirty(); run(400,16);
    const t1=S.simT; run(5,16);
    ok('电容充放电结束后进入「已稳定」，不再推进仿真时间',S.settled===true&&S.simT===t1,'simT='+S.simT.toFixed(3)); }
  /* 14) 标签大小随缩放缓变 */
  { api.loadPreset('series'); run(4);
    const z1=S.zoom, k1=api.labelK(); S.zoom=0.4; const k2=api.labelK();
    ok('标签大小按 zoom^0.7 缓变（缩小画布时标签不会缩到看不清）',
       Math.abs(k1-S.labelScale/Math.pow(z1,0.7))<1e-9&&k2>k1*1.5,
       'zoom '+z1.toFixed(2)+' → '+k1.toFixed(2)+'，zoom 0.4 → '+k2.toFixed(2)); }
  api.loadPreset('series'); run(2);
}

console.log('P. 编号 / 符号 / 悬空引脚 / 教学细节');
{
  const T=(c,i)=>({t:'term',c:c.id,i});
  const blank=()=>{ S.comps=[];S.wires=[];S.points=[];S.sig='';S.sel=null;S.wiring=null;S.multi={comps:[],points:[],wires:[]}; };
  /* 1) 编号按前缀统计且不重名 */
  { blank();
    api.addComp('npn',100,100,0,{}); api.addComp('pnp',200,100,0,{});
    api.addComp('rheostat',300,100,0,{}); api.addComp('pot',400,100,0,{}); api.addComp('rheostat4',500,100,0,{});
    api.addComp('voltmeter',600,100,0,{}); api.addComp('ammeter',700,100,0,{});
    const names=S.comps.map(c=>c.name);
    ok('同名元件不再撞名：NPN / PNP、变阻器 / 电位器、电压表 / 三极管各自分开编号',
       new Set(names).size===names.length&&names.includes('V1')&&names.includes('V2')&&names.includes('V3')
       &&names.includes('RP1')&&names.includes('RP2')&&names.includes('RP3')&&names.includes('A1'),names.join(',')); }
  /* 2) 悬空引脚不编号、不标注电位 */
  { blank();
    const E=api.addComp('source',200,300,0,{V:6}); const R=api.addComp('resistor',400,300,0,{R:10});
    api.addWire(T(E,0),T(R,0)); api.addWire(T(R,1),T(E,1));           /* 一条回路 */
    for(let i=0;i<4;i++) api.addComp('resistor',100+i*120,100,0,{R:10});   /* 4 个没接线的元件 */
    api.markDirty(); run(4);
    const names=S.net.names.filter(Boolean), ls=api.labelList();
    ok('没接线的元件引脚不编号、不标电位（不再冒出一堆「X 点 0.00 V」）',
       names.length===2&&names.includes('0')&&ls.filter(L=>L.kind==='v').length===2
       &&ls.filter(L=>L.kind==='v').every(L=>!L.text.startsWith('点')),
       names.join(',')+'；电位标签 '+ls.filter(L=>L.kind==='v').length+' 个');
    ok('节点电位列表里也没有悬空节点',getEl('legend').innerHTML.indexOf('undefined')<0
       &&(getEl('legend').innerHTML.match(/class="li"/g)||[]).length===2); }
  /* 3) 电源符号带正负极标记，元件库图标也带 */
  ok('电源符号上画了「＋ / −」极性标记',html.includes("g.fillText('+',-24,-20)")&&html.includes("g.fillText('−',24,-20)"));
  /* 4) 滑动变阻器的滑片跟着 k 移动 */
  ok('滑动变阻器的滑片位置随 k 变化',/case 'rheostat':\{[\s\S]{0,200}const xw=-34\+68\*Math\.min\(1,Math\.max\(0,\+c\.k\)\)/.test(html));
  /* 5) 四接线柱滑动变阻器：一上一下才能变阻 */
  { const I=(a,b)=>{ blank();
      const E=api.addComp('source',200,300,0,{V:6}), K=api.addComp('rheostat4',400,300,0,{Rmax:100,k:0.5});
      api.addWire(T(E,0),T(K,a)); api.addWire(T(K,b),T(E,1));
      const net=api.buildNet(S.comps,S.wires,S.points); const res=api.simulate(net,{steady:true});
      return res.ok?Math.abs(res.vn[net.refNode({t:'term',c:E.id,i:0})]-res.vn[net.refNode({t:'term',c:E.id,i:1})])/Math.abs(net.paths.find(p=>p.comp===E.id).el.I):NaN; };
    const iAC=I(0,2), iAD=I(0,3), iBC=I(1,2), iAB=I(0,1), iCD=I(2,3);
    ok('四接线柱：接 A–C / A–D / B–C 都是 50 Ω（滑片在中间），接 A–B 是 100 Ω 定值，接 C–D 几乎为 0',
       Math.abs(iAC-50)<0.05&&Math.abs(iAD-50)<0.05&&Math.abs(iBC-50)<0.05&&Math.abs(iAB-100)<0.1&&iCD<0.01,
       [iAC,iAD,iBC,iAB,iCD].map(v=>v.toFixed(3)).join(' / ')+' Ω');
    { blank(); const E=api.addComp('source',200,300,0,{V:6}), K=api.addComp('rheostat4',400,300,0,{Rmax:100,k:0.5});
      api.addWire(T(E,0),T(K,0)); api.addWire(T(K,2),T(E,1)); api.markDirty(); run(3);
      const m=api.compMeas(K);
      ok('四接线柱的属性面板写清了接法',m.some(r=>r[0]==='接法'&&String(r[1]).includes('一上一下')),JSON.stringify(m.map(r=>r[0]))); } }
  /* 6) 小灯泡亮度按功率算，超过额定电压有提醒 */
  { blank();
    const E=api.addComp('source',200,300,0,{V:6}), L=api.addComp('lamp',400,300,0,{R:10});
    api.addWire(T(E,0),T(L,0)); api.addWire(T(L,1),T(E,1)); api.markDirty(); run(4);
    const b=api.compMeas(L).find(r=>r[0]==='亮度');
    ok('灯泡亮度按「实际功率 ÷ 额定功率」显示，超过额定电压会提醒',
       !!b&&b[1].startsWith('400%')&&b[1].includes('超过额定电压'),b?b[1]:'无');
    E.V=1.5; api.markDirty(); run(4);
    const b2=api.compMeas(L).find(r=>r[0]==='亮度');
    ok('降到 1.5 V 时亮度是 25%，不再写死「最亮」',!!b2&&b2[1]==='25%',b2?b2[1]:'无'); }
  /* 7) 电流默认可见；节点标签颜色只用小圆点 */
  { api.loadPreset('series'); S.showI=true; run(4);
    const ls=api.labelList();
    ok('「导线电流」默认打开（按钮默认点亮，电路里默认画电流标签）',
       html.includes('showV:true, showI:true')&&html.includes('id="tgI" class="wide on"')&&ls.some(L=>L.kind==='i'));
    ok('节点电位标签文字统一深色，节点颜色只画小圆点',
       ls.filter(L=>L.kind==='v').every(L=>L.stroke==='#0f172a'&&L.fg==='#0f172a'&&typeof L.dot==='string')); }
  /* 8) 教学用词 */
  ok('属性面板不再出现「电动势」「材料常数 B」',!html.includes('电动势')&&!html.includes('材料常数 B'));
  ok('图例不再出现「对数」',!getEl('currentLegend').innerHTML.includes('对数'));
  api.loadPreset('series'); run(2);
}

console.log('Q. 新元件摆放 / 重做 / 曲线收起 / 触屏长按');
{
  const T=(c,i)=>({t:'term',c:c.id,i});
  const blank=()=>{ S.comps=[];S.wires=[];S.points=[];S.sig='';S.sel=null;S.wiring=null;S.multi={comps:[],points:[],wires:[]}; };
  /* 1) 新元件自动找空位，不再堆在中心 */
  { blank(); api.setTool('select');
    const placed=[];
    for(const t of ['resistor','resistor','lamp','source','npn','rheostat4','resistor']){
      const p=api.freeSpot(t); const c=api.addComp(t,p.x,p.y,0); placed.push({t:t,x:p.x,y:p.y,b:api.boxOf(t,p.x,p.y)});
    }
    let hit=0;
    for(let i=0;i<placed.length;i++) for(let j=i+1;j<placed.length;j++){
      const a=placed[i].b,b=placed[j].b;
      if(a.x0<b.x1&&a.x1>b.x0&&a.y0<b.y1&&a.y1>b.y0) hit++;
    }
    ok('连续添加 7 个元件：新元件自动落在空位，互不重叠',hit===0,'重叠 '+hit+' 对'); }
  /* 2) 重做 */
  { blank(); api.pushHist();
    const R=api.addComp('resistor',200,200,0,{R:10}); api.markDirty(); run(3);
    api.undo(); run(2); const n1=S.comps.length;
    api.redo(); run(2); const n2=S.comps.length, back=!!api.compById(R.id);
    api.undo(); api.pushHist(); api.addComp('lamp',400,400,0,{R:10}); api.markDirty(); run(2);
    api.redo(); run(2);
    ok('撤销之后可以重做（Ctrl+Y / Ctrl+Shift+Z / 顶部按钮）',n1===0&&n2===1&&back&&S.redoHist.length===0,
       '撤销后 '+n1+' 个 → 重做后 '+n2+' 个；有新改动后重做栈清空'); }
  /* 3) 曲线可以收起 */
  { api.loadPreset('series'); run(3);
    const before=S.chartOpen;
    getEl('btnChart').onclick();
    const off=S.chartOpen; getEl('btnChart').onclick();
    ok('底部曲线可以一键收起 / 展开（屏幕矮时默认收起）',
       before===true&&off===false&&S.chartOpen===true&&html.includes('#chartWrap.closed')&&html.includes('clamp(120px,22vh,196px)')); }
  /* 4) 触屏长按：标签 = 隐藏；元件 / 导线 = 弹出快捷菜单 */
  { api.loadPreset('series'); run(4);
    const L=S.labelRects.find(l=>l.kind==='v');
    api.longPress({clientX:100,clientY:100},{x:L.x+L.w/2,y:L.y+L.h/2});
    ok('长按标签 = 隐藏这个标签（触屏没有右键）',S.labelHidden[L.key]===true);
    const c=S.comps.find(x=>x.type==='resistor');
    api.longPress({clientX:120,clientY:120},{x:c.x,y:c.y});
    const menu=getEl('actMenu').innerHTML;
    ok('长按元件 = 选中并弹出快捷菜单（删除 / 旋转 / 镜像）',
       S.sel&&S.sel.kind==='comp'&&S.sel.id===c.id&&menu.includes('删除')&&menu.includes('旋转')&&menu.includes('镜像'),menu);
    const w=S.wires[0]; api.longPress({clientX:120,clientY:120},{x:(api.refPos(w.a).x+api.refPos(w.b).x)/2,y:(api.refPos(w.a).y+api.refPos(w.b).y)/2});
    ok('长按导线 = 选中并弹出删除菜单',S.sel&&S.sel.kind==='wire'&&getEl('actMenu').innerHTML.includes('删除'));
    ok('属性面板里导线和连接点也有「删除」按钮（不依赖右键）',
       (S.sel={kind:'wire',id:w.id},api.renderProp(),getEl('propBody').innerHTML.includes('删除这根导线'))
       &&(S.sel={kind:'point',id:(api.addPoint(50,50),S.points[S.points.length-1].id)},api.renderProp(),getEl('propBody').innerHTML.includes('删除这个连接点')));
    S.sel=null; }
  /* 5) 字号和面板宽度 */
  ok('界面正文 14 px、小字 12~13 px，大屏 / 投影再放大一档',
     html.includes('font-size:14px;overflow:hidden')&&html.includes('.pal span{font-size:12px')
     &&html.includes('@media (min-width:1700px),(min-height:1050px)'));
  api.loadPreset('series'); run(2);
}

console.log('R. AI 画电路：需求 → JSON → 校验 → 打开');
(async()=>{
  const T=(c,i)=>({t:'term',c:c.id,i});
  /* 1) 提示词文档与页面内常量一致，并且元件表覆盖全部元件类型 */
  const mdPath=require('path').join(__dirname,'AI-电路生成-提示词.md');
  const md=fs.readFileSync(mdPath,'utf8');
  const m=md.match(/<!-- PROMPT:START -->([\s\S]*?)<!-- PROMPT:END -->/);
  ok('AI-电路生成-提示词.md 存在且带提示词标记',!!m);
  ok('页面内提示词与文档逐字一致（不会各改各的）',
     !!m&&m[1].trim()===api.AI_SYSTEM_PROMPT.trim());
  { /* 用页面里的 COMP_DEFS 校验提示词：每种 type 都要出现 */
    const defs=api.COMP_DEFS;
    const miss=Object.keys(defs).filter(t=>!api.AI_SYSTEM_PROMPT.includes(t+'：'));
    ok('提示词元件表覆盖全部 '+Object.keys(defs).length+' 种元件',miss.length===0,miss.join(',')||'全部覆盖');
  }
  /* 2) 提示词里的示例 JSON 能被解析并真正求解 */
  { const ex=api.AI_SYSTEM_PROMPT.match(/\{"app":"circuit-sim"[\s\S]*\}\]\}/);
    const r=ex?api.aiParse(ex[0]):{ok:false,err:'示例没找到'};
    if(r.ok) api.aiApply(ex[0]);
    run(4);
    const I=S.net?Math.abs(S.net.wireEls.get(S.wires[0].id).I):0;
    ok('提示词里的示例电路能直接打开并求解（串联 6V / 60Ω = 0.1 A）',
       r.ok&&S.comps.length===3&&S.wires.length===5&&Math.abs(I-0.1)<1e-3,
       r.ok?('元件 '+S.comps.length+'，I='+api.fmtI(I)):r.err);
  }
  /* 3) 容错：代码块、前后废话、缺 app/v、用元件名 / 字符串 / 数组引用引脚、缺 id、缺坐标 */
  {
    const sloppy='好的，下面是你需要的电路：\n```json\n'+
      '{"name":"AI 并联","comps":['+
      '{"type":"source","x":120,"y":260,"rot":1,"V":6,"name":"E1"},'+
      '{"type":"resistor","R":100,"name":"R1"},'+                       /* 缺 id 和坐标 */
      '{"type":"resistor","x":520,"y":140,"R":200,"name":"R2"}'+
      '],"wires":['+
      '["E1:0","R1:0"],["E1:0","R2:0"],["R1:1","E1:1"],["R2:1","E1:1"]'+
      ']}\n```\n希望有帮助！';
    const r=api.aiParse(sloppy);
    if(r.ok) api.aiApply(sloppy);
    run(4);
    ok('AI 回复带代码块 / 解释文字 / 漏 app 和 v / 漏 id / 用 "E1:0" 写导线 —— 都能自动清洗并打开',
       r.ok&&S.comps.length===3&&S.wires.length===4&&S.res&&S.res.ok,
       r.ok?('元件 '+S.comps.length+'，导线 '+S.wires.length+'，求解 '+(S.res&&S.res.ok)):r.err);
    ok('缺坐标的元件被自动摆到空位（不是 (0,0)）',S.comps.every(c=>c.x!==0&&c.y!==0));
    ok('元件编号按前缀自动补全（E1 / R1 / R2）',
       S.comps.map(c=>c.name).sort().join(',')==='E1,R1,R2',S.comps.map(c=>c.name).join(','));
  }
  /* 4) 其它引用写法：对象 {comp,pin}、{t:'pt',p} 缺 id 的连接点 */
  {
    const alt='{"comps":[{"id":1,"type":"source","x":100,"y":200,"rot":1,"V":3},{"id":2,"type":"lamp","x":300,"y":200,"R":10}],'+
      '"points":[{"x":200,"y":140}],'+
      '"wires":[{"a":{"comp":"E1","pin":0},"b":{"point":3}},{"a":{"t":"pt","p":3},"b":{"c":2,"i":0}},{"a":{"t":"term","c":2,"i":1},"b":{"t":"term","c":1,"i":1}}]}';
    const r=api.aiParse(alt);
    ok('对象式引脚引用 {comp,pin}、{c,i}、{point} 以及缺 id 的连接点都能识别',r.ok,r.ok?'ok':r.err);
  }
  /* 5) 坏数据要拒绝并说清楚原因 */
  {
    const bad1=api.aiParse('我不想画电路');
    ok('AI 回复里没有 JSON 时给出明确提示',!bad1.ok&&bad1.err.includes('没有找到 JSON'),bad1.err);
    const bad2=api.aiParse('{"comps":[{"id":1,"type":"source","x":100,"y":100}],"wires":[{"a":{"t":"term","c":1,"i":0},"b":{"t":"term","c":1,"i":9}}]}');
    ok('导线接到不存在的引脚时拒绝打开',!bad2.ok&&bad2.err.includes('不存在'),bad2.err);
    const bad3=api.aiParse('{"comps":[{"id":1,"type":"motor","x":100,"y":100}],"wires":[]}');
    ok('不认识的元件类型时拒绝打开',!bad3.ok&&bad3.err.includes('不认识'),bad3.err);
    const bad4=api.aiParse('{not json}');
    ok('JSON 语法错误时拒绝打开',!bad4.ok&&bad4.err.includes('JSON'),bad4.err);
  }
  /* 6) 生成后进入模板库、可撤销；重名模板自动加序号 */
  { const n0=api.getTPLS().length;
    const r=api.aiApply(api.AI_SYSTEM_PROMPT.match(/\{"app":"circuit-sim"[\s\S]*\}\]\}/)[0]);
    run(3);
    const n1=api.getTPLS().length;
    api.undo(); run(3);
    ok('AI 生成的电路会存进「我的模板」，并且可以撤销回上一份',
       r.ok&&n1===n0+1&&S.comps.length===3, '模板 '+n0+' → '+n1);
  }
  /* 7) 接口配置：只存本机、地址校验 */
  { sandbox.window.localStorage.removeItem(api.AI_CFG_KEY);
    ok('没配置接口时 aiCfgGet 返回 null',api.aiCfgGet()===null);
    getEl('aiUrl').value='ftp://x'; getEl('aiKey').value='k'; getEl('aiModel').value='m';
    const bad=api.aiCfgSave();
    getEl('aiUrl').value='https://api.example.com/v1/chat/completions'; getEl('aiKey').value='sk-test'; getEl('aiModel').value='test-model';
    const good=api.aiCfgSave();
    const c=api.aiCfgGet();
    ok('接口设置：拒绝非 http(s) 地址，保存后可读回（存在本机 localStorage）',
       bad===false&&good===true&&c&&c.url.includes('api.example.com')&&c.key==='sk-test'&&c.model==='test-model'
       &&String(sandbox.window.localStorage.getItem(api.AI_CFG_KEY)).includes('sk-test'));
  }
  /* 8) 直连 AI：成功路径 / 错误路径 / 没配接口走手动 */
  { const example=api.AI_SYSTEM_PROMPT.match(/\{"app":"circuit-sim"[\s\S]*\}\]\}/)[0];
    getEl('aiReq').value='6V 电源、变阻器、10Ω 电阻串联';
    sandbox.window.fetch=async()=>({ok:true,status:200,json:async()=>({choices:[{message:{content:'```json\n'+example+'\n```'}}]})});
    const r1=await api.aiAsk(); run(3);
    ok('配置接口后：点一下就把需求发给 AI，返回的 JSON 自动打开',
       r1.ok&&S.comps.length===3&&S.res&&S.res.ok&&getEl('aiMsg').textContent.includes('已生成并打开'),getEl('aiMsg').textContent.slice(0,40));
    sandbox.window.fetch=async()=>({ok:false,status:401,json:async()=>({})});
    const r2=await api.aiAsk();
    ok('接口报错时给出看得懂的中文提示（401 → 密钥不对）',
       !r2.ok&&getEl('aiMsg').textContent.includes('401')&&getEl('aiMsg').textContent.includes('密钥不对'),getEl('aiMsg').textContent.slice(0,60));
    sandbox.window.fetch=async()=>({ok:true,status:200,json:async()=>({choices:[{message:{content:'抱歉，我画不了'}}]})});
    const r3=await api.aiAsk();
    ok('AI 返回的不是电路 JSON 时提示没通过检查',!r3.ok&&getEl('aiMsg').textContent.includes('没通过检查'),getEl('aiMsg').textContent.slice(0,60));
    sandbox.window.localStorage.removeItem(api.AI_CFG_KEY);
    const r4=await api.aiAsk();
    ok('没配置接口时自动走「复制提示词」的手动流程并给出下一步指引',
       r4.manual===true&&(getEl('aiMsg').textContent.includes('复制')||getEl('aiMsg').textContent.includes('粘贴')));
    getEl('aiReq').value='';
    const r5=await api.aiAsk();
    ok('需求为空时提示先写需求',!r5.ok&&getEl('aiMsg').textContent.includes('先'),getEl('aiMsg').textContent);
  }
  /* 9) 提示词 = 系统提示 + 学生需求 */
  ok('复制给 AI 的提示词包含系统提示和学生的原话',
     api.aiPromptText('画一个并联电路').includes(api.AI_SYSTEM_PROMPT)&&api.aiPromptText('画一个并联电路').includes('我的需求：画一个并联电路'));
  /* 10) 链接直接打开：#circuit=<base64url> */
  { const ex=api.AI_SYSTEM_PROMPT.match(/\{"app":"circuit-sim"[\s\S]*\}\]\}/)[0];
    const b64=Buffer.from(ex,'utf8').toString('base64url');
    const back=api.b64uDecode(b64);
    const r=api.aiParse(back);
    ok('链接里的 base64url 电路数据能解码、校验（用于 circuit-sim.html#circuit=… 直接打开）',
       r.ok&&back===ex); }
  /* 11) 模板里重名元件清洗（上一轮遗漏：usedNames 没记录已用名字） */
  { const t=JSON.parse(JSON.stringify(api.tplPack('重名测试')));
    t.comps[0].name='同名'; if(t.comps[1]) t.comps[1].name='同名';
    const r=api.tplParse(JSON.stringify(t));
    ok('模板里两个元件同名时第二个自动改名',r.ok&&r.tpl.comps[0].name!==r.tpl.comps[1].name,
       r.ok?r.tpl.comps.slice(0,2).map(c=>c.name).join(' / '):r.err); }
  console.log('\n通过 '+pass+' 项，失败 '+fail+' 项');
  process.exit(fail?1:0);
})().catch(e=>{ console.log('测试脚本异常：'+e.stack); process.exit(1); });
