import assert from 'node:assert/strict';
import test from 'node:test';
import { positiveInteger, optionalLimit, localDateTime, giftState, rewardSummary } from './giftCodes.ts';
test('optional cap is unlimited only when blank; invalid money/limits are rejected',()=>{
 assert.equal(optionalLimit(''),null); assert.equal(optionalLimit('  '),null); assert.equal(positiveInteger('200'),200);
 for(const s of ['0','-1','1.5','1e3','2147483648','abc']) assert.throws(()=>positiveInteger(s));
});
test('expiry and exhausted states distinguish enabled from actually redeemable',()=>{
 const c={isActive:true,startsAt:'2026-11-01T00:00:00Z',expiresAt:null as string|null,maxRedemptions:null as number|null,redemptionCount:100};
 const now=Date.parse('2026-11-29T00:00:00Z');
 assert.equal(giftState(c,now),'Đang có hiệu lực'); assert.equal(giftState({...c,maxRedemptions:1},now),'Hết lượt quy đổi');
 assert.equal(giftState({...c,expiresAt:new Date(now).toISOString()},now),'Hết hạn');
 assert.equal(giftState({...c,startsAt:'2026-12-01T00:00:00Z'},now),'Chưa bắt đầu');
 assert.equal(giftState({...c,isActive:false},now),'Đã ngừng sử dụng');
 assert.equal(localDateTime(null),''); assert.match(localDateTime('2026-11-29T00:00:00Z'),/^2026-11-29T\d{2}:00$/);
});

test('bundle summary shows actual awarded heroes and keeps legacy receipts readable', () => {
 assert.equal(rewardSummary({rewardKind:'bundle',rewardQuantity:1,rewards:{coinAmount:200,heroes:[{heroName:'Lê Lợi'},{heroName:'Quang Trung'}]}}),'200 Coin + Lê Lợi + Quang Trung');
 assert.equal(rewardSummary({rewardKind:'coin',rewardQuantity:1000}),'1.000 Coin');
 assert.equal(rewardSummary({rewardKind:'bundle',rewardQuantity:1,rewards:{coinAmount:0,heroes:[{heroName:'Lê Lợi'}]}}),'Lê Lợi');
});
