import assert from 'node:assert/strict';
import { extractSimpleCountText } from '../shared/finance/countAssistText.js';

for(const phrase of [
  'Fiz a contagem aqui, deu 300 de dízimo e 200 de oferta.',
  'Ah, trezentão de dizmo e duzentos de ofeta',
  'Oferta deu 200, dízimo deu 300',
  'Dízimo: 300; ofertas: 200',
  'Deu R$ 300 reais de dízimo e R$ 200 de oferta',
]){
  const r=extractSimpleCountText(phrase);
  assert.equal(r.status,'candidate',phrase);
  if(r.status!=='candidate')throw new Error(phrase);
  assert.equal(r.candidates.lines.find(l=>l.purpose==='tithe')?.amountCents,30000,phrase);
  assert.equal(r.candidates.lines.find(l=>l.purpose==='offering')?.amountCents,20000,phrase);
  assert.equal(r.review.status,'clarify','Never assume cash from the phrase alone');
}
for(const phrase of [
  'Deu 300 de dízimo e 200 de oferta, tudo em dinheiro',
  'Dízimo deu 300 em dinheiro e oferta deu 200 em dinheiro',
  'Trezentos de dízimo em dinheiro e duzentos de oferta em dinheiro'
]){
  const r=extractSimpleCountText(phrase);
  assert.equal(r.status,'candidate',phrase);
  if(r.status!=='candidate'||r.review.status!=='review_required')throw new Error(phrase);
  assert.equal(r.review.totalCents,50000);
  assert.equal(r.review.requiresHumanConfirmation,true);
}
const precise=extractSimpleCountText('Dízimo 1.234,56 em dinheiro e oferta 0 em dinheiro');
assert.equal(precise.status,'candidate');
if(precise.status==='candidate'&&precise.review.status==='review_required')assert.equal(precise.review.totalCents,123456);else throw new Error('precise');
const words=extractSimpleCountText('Cento e vinte e três de dízimo e duzentos e cinquenta de oferta, tudo em dinheiro');
assert.equal(words.status,'candidate');
if(words.status==='candidate'&&words.review.status==='review_required')assert.equal(words.review.totalCents,37300);else throw new Error('words');
const mixed=extractSimpleCountText('300 de dízimo no pix e 200 de oferta em dinheiro');
assert.equal(mixed.status,'candidate');
if(mixed.status==='candidate'&&mixed.review.status==='review_required')assert.deepEqual(mixed.review.lines.map(l=>l.receiptMethod),['pix','cash']);else throw new Error('mixed');
for(const [phrase,total] of [
  ['Dízimo 300, não, 350; oferta 200, tudo em dinheiro',55000],
  ['Dízimo duzentos... não, duzentos e cinquenta; oferta 200, tudo em dinheiro',45000],
  ['Dois mil e quinhentos de dízimo e zero de oferta, tudo em dinheiro',250000],
  ['Mil duzentos e trinta e quatro de dízimo e cem de oferta, tudo em dinheiro',133400],
  ['Dízimo 300; oferta 200, corrigindo, 0, tudo em dinheiro',30000],
] as const){
  const r=extractSimpleCountText(phrase);
  assert.equal(r.status,'candidate',phrase);
  if(r.status!=='candidate'||r.review.status!=='review_required')throw new Error(phrase);
  assert.equal(r.review.totalCents,total,phrase);
  assert.equal(r.review.requiresHumanConfirmation,true);
}
for(const phrase of [
  'Dízimo 300, não, 350, não, 400; oferta 200',
  'Dízimo 300, não, ; oferta 200',
  'Dízimo 300, não, reais; oferta 200',
  'Dízimo 300, não, 350 e pouco; oferta 200',
  'Dízimo 2 mil; oferta 200',
  'Dízimo dois mil mil; oferta 200',
  'Dízimo 300 em dinheiro, não, 350 no Pix; oferta 200',
  '300 de dízimo e 200 e pouco de oferta',
  'Não foi 300 de dízimo e 200 de oferta',
  '300 de dízimo e 200 de oferta e 80 de outra coisa',
  '300 de dízimo e 200 de dízimo',
  '300 de dízimo no pix e 200 de oferta, tudo em dinheiro',
  '300 de dízimo e 200 de oferta?',
  '300.50 de dízimo e 200 de oferta',
  '300 de dízimo e oferta',
  '300 de dízimo e -200 de oferta',
  '300 de dízimo',
  'Paguei 300 de dízimo e 200 de oferta',
  '300 de dízimo e 200 de oferta, mas foi ontem',
])assert.deepEqual(extractSimpleCountText(phrase),{status:'unsupported'},phrase);
console.log('Count Assist text: colloquial PT-BR, exact cents, methods, ambiguity, explicit same-field correction and confirmation boundaries passed');
