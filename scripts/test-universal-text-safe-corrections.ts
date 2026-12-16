import assert from 'node:assert/strict';
import { parseUniversalTextIntent as parse } from '../shared/finance/universalInputIntent.js';
const now=new Date(2026,11,16,12);
const intent=(s:string)=>parse(s,now);
const exact=[
 ['Paguei R$ 1234 no Pix hoje',123400],
 ['Paguei R$ 1.234,56 hoje',123456],
 ['Paguei R$ 1234.56 hoje',123456],
 ['Paguei cento e cinquenta reais no Pix hoje',15000],
 ['Paguei duzentos... não, duzentos e cinquenta no Pix hoje',25000],
 ['Paguei 200, não, 250 no Pix hoje',25000],
 ['Paguei 200, quer dizer, 250 no Pix hoje',25000],
 ['Recebi 500 de oferta ontem',50000],
 ['Paguei R$ 0,01 hoje',1],
 ['Paguei dois mil reais hoje',200000],
 ['Paguei vinte mil reais hoje',2000000],
 ['Paguei dois mil e quinhentos reais hoje',250000],
 ['Paguei mil duzentos e trinta e quatro reais hoje',123400],
 ['Paguei um milhão de reais hoje',100000000],
 ['Paguei dois milhões e trezentos mil reais hoje',230000000],
 ['Paguei mil, não, dois mil reais hoje',200000],
] as const;
for(const [s,amount] of exact){const p=intent(s);assert.equal(p.amountCents,amount,s);assert.equal(p.clarification,undefined,s);}
for(const s of ['Paguei 2 mil hoje','Paguei um milhão e meio hoje','Paguei dois bilhões hoje','Paguei cem e mil hoje','Paguei dois mil mil hoje','Paguei 100 e 200 hoje','Paguei aproximadamente 200 hoje','Paguei 100 a 200 hoje','Paguei 1,234 hoje','Paguei 10% hoje','Paguei -200 hoje','Paguei 200,1234 hoje','Paguei 2 parcelas hoje','Paguei 200 e pouco hoje','Paguei 100, não, 200 e 300 hoje']){
 const p=intent(s);assert.equal(p.amountCents,null,s);assert.equal(p.clarification,'amount',s);
}
for(const s of ['Agendei pagamento de 200 para amanhã','Pagamento agendado de 200 hoje','Paguei 200 em 17/12/2026','Vou pagar 200 amanhã','Pagamento pendente de 200 hoje']){
 const p=intent(s);assert.equal(p.direction,null,s);assert.equal(p.clarification,'scheduled',s);
}
for(const s of ['Não paguei 200 hoje','Recebi 200 e paguei 100 hoje','Paguei 100 no Pix e em dinheiro hoje']){
 const p=intent(s);assert.equal(p.direction,null,s);assert.ok(p.clarification,s);
}
for(const s of ['Paguei 100 em 31/02/2026','Paguei 100 em 2026-02-30','Paguei 100 hoje ou ontem','Paguei 100 em 15/12 e 16/12']){
 const p=intent(s);assert.equal(p.occurredAt,null,s);assert.equal(p.clarification,'date',s);
}
assert.equal(intent('Paguei 150 por transferência bancária hoje').direction,'expense');
assert.equal(intent('Paguei 150 por transferência bancária hoje').paymentMethod,'bank_transfer');
assert.equal(intent('Transferi 320 hoje').direction,'transfer');
assert.equal(intent('Paguei 150 em 15/12/2026').occurredAt,'2026-12-15');
assert.equal(intent('Paguei 150 ontem').occurredAt,'2026-12-15');
assert.equal(intent('Paguei 150 hoje '+ 'x'.repeat(1000)).direction,null);
console.log('Natural finance input: exact cents, self-corrections, ambiguities, scheduled/negative payments, dates and transfer classification passed.');

for(const s of ['Paguei 200 e paguei 100 hoje','Recebi 100 e recebi 200 hoje','Transferi 50 e transferi 80 hoje']){const p=intent(s);assert.equal(p.direction,null,s);assert.equal(p.amountCents,null,s);assert.equal(p.clarification,'multiple',s);}
