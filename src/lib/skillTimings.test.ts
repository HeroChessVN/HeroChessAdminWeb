import assert from 'node:assert/strict';
import test from 'node:test';
import { timerValues, type SkillTiming } from './skillTimings.ts';
test('timers validate integer ranges and never forward arbitrary fields', () => {
 const skill: SkillTiming = { id:'1',kind:'team',name:'Shield',code:'khien',factionCode:null,heroes:[],revision:'r',constraint:null,
  timers:[{key:'cooldownTurns',label:'Cooldown',value:13,min:1,max:32767},{key:'durationTurns',label:'Duration',value:4,min:1,max:32767}] };
 assert.deepEqual(timerValues(skill,{cooldownTurns:'15',durationTurns:'6',effect:'999'}),{cooldownTurns:15,durationTurns:6});
 for (const raw of ['', '0', '-1', '1.5', '1e3', '32768']) assert.throws(()=>timerValues(skill,{cooldownTurns:raw,durationTurns:'4'}));
 assert.throws(()=>timerValues(skill,{cooldownTurns:'15'}));
});
