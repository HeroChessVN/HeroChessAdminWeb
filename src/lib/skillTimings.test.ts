import assert from 'node:assert/strict';
import test from 'node:test';
import { describeLamSon } from './skillTimings.ts';
test('[BR-ADM-03] Lam Sơn displays stored timers without injecting draft defaults', () => {
 const old = { enabled:true, supportTurns:null, cooldownTurns:15, maxUses:null };
 assert.match(describeLamSon(old), /Dự báo cũ.*chưa đặt/);
 assert.match(describeLamSon({...old, supportTurns:4, maxUses:2}), /4 lượt chung.*15.*2/);
 assert.equal(describeLamSon({...old, enabled:false}), 'Đã tắt');
});
import { timerValues, type SkillTiming } from './skillTimings.ts';
test('[BR-ADM-03] timers validate integer ranges and never forward arbitrary fields', () => {
 const skill: SkillTiming = { id:'1',kind:'team',name:'Shield',code:'khien',factionCode:null,heroes:[],revision:'r',constraint:null,
  timers:[{key:'cooldownTurns',label:'Cooldown',value:13,min:1,max:32767},{key:'durationTurns',label:'Duration',value:4,min:1,max:32767}] };
 assert.deepEqual(timerValues(skill,{cooldownTurns:'15',durationTurns:'6',effect:'999'}),{cooldownTurns:15,durationTurns:6});
 for (const raw of ['', '0', '-1', '1.5', '1e3', '32768']) assert.throws(()=>timerValues(skill,{cooldownTurns:raw,durationTurns:'4'}));
 assert.throws(()=>timerValues(skill,{cooldownTurns:'15'}));
 const support = {...skill,timers:[skill.timers[0],{key:'supportTurns',label:'Hiệu lực',min:1,max:15,value:5},
   {key:'maxUses',label:'Số lần',min:1,max:10,value:3}]};
 const values={cooldownTurns:'15',supportTurns:'5',maxUses:'3'};
 assert.equal(timerValues(support,values).maxUses,3);
 assert.throws(()=>timerValues(support,{...values,cooldownTurns:'5'}));
 assert.throws(()=>timerValues(support,{...values,maxUses:'11'}));
});
