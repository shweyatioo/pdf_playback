import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanItems, buildSentences, type Item } from '../src/document.ts';
const item = (id: string,text: string,page: number,y: number,height=12): Item => ({id,text,page,y,height,x:40,width:300,font:'serif'});
const pages = [{width:600,height:800},{width:600,height:800}];
test('repeated margins are removed, but genuine headings survive',()=>{
  const cleaned = cleanItems([item('h1','Article name',0,20),item('h2','Article name',1,20),item('title','Article name',0,150,28),item('b','A useful article body with sufficient length to establish the body font.',0,230),item('f1','Page 1 of 2',0,770),item('f2','Page 2 of 2',1,770)],pages);
  for (const id of ['h1','h2','f1','f2']) assert.ok(cleaned.find(i=>i.id===id)?.skipped);
  assert.equal(cleaned.find(i=>i.id==='title')?.skipped,undefined);
});
test('cross-page sentences preserve source references',()=>{
  const sentences=buildSentences([item('a','This sentence crosses',0,720),item('b','a page boundary. Another sentence.',1,90)]);
  assert.equal(sentences[0].text,'This sentence crosses a page boundary.');
  assert.deepEqual(sentences[0].refs.map(r=>r.id),['a','b']);
  assert.equal(sentences[1].text,'Another sentence.');
  assert.equal(sentences[1].refs[0].start,17);
});
test('related content stops narration and restoring fragments restores their mapping',()=>{
  const cleaned=cleanItems([item('body','Main article.',0,100),item('related','Recommended For You',1,500),item('link','Other article',1,540)],pages);
  assert.equal(buildSentences(cleaned).length,1);
  cleaned[2].skipped=undefined;
  assert.equal(buildSentences(cleaned).at(-1)?.refs[0].id,'link');
});
test('author initials remain a single narration clip and biography is excluded',()=>{
  const cleaned=cleanItems([item('author','by James R. Detert',0,100),item('body','The article begins here.',0,180),item('bio','James R. Detert is the author of a book.',1,500),item('bio2','He works at a university.',1,520)],pages);
  const sentences=buildSentences(cleaned);
  assert.equal(sentences[0].text,'by James R. Detert');
  assert.equal(sentences.length,2);
  assert.equal(cleaned[2].skipped,'Author biography');
});
test('summary cleanup stops at the more control',()=>{
  const cleaned=cleanItems([item('s','Summary. A short preview...',0,100),item('m','more',0,120),item('b','The actual article starts here.',0,160)],pages);
  assert.equal(cleaned[0].skipped,'Article summary');
  assert.equal(cleaned[2].skipped,undefined);
});

test('late PDF drawing commands do not make summary cleanup swallow the opening',()=>{
  const source=[item('s','Summary. Preview...',0,100,10),item('b','The opening continues',0,160,12),item('m','more',0,100,10),item('next','on the next page.',1,20,12)];
  source[2].x=400;
  const cleaned=cleanItems(source,pages);
  assert.equal(cleaned.find(i=>i.id==='b')?.skipped,undefined);
  assert.equal(buildSentences(cleaned)[0].text,'The opening continues on the next page.');
});
test('summary without a more link stops at the body instead of discarding the page',()=>{
  const cleaned=cleanItems([item('s','Summary. Short preview.',0,100,10),item('b','Opening paragraph.',0,145,12)],pages);
  assert.equal(cleaned[1].skipped,undefined);
});
test('touching font fragments join into words and retain exact PDF offsets',()=>{
  const a=item('a','A fi',0,100),b=item('b','ne result.',0,100);a.width=20;b.x=60;
  const sentences=buildSentences(cleanItems([b,a],pages));
  assert.equal(sentences[0].text,'A fine result.');
  assert.deepEqual(sentences[0].refs,[{id:'a',start:0,end:4},{id:'b',start:0,end:10}]);
});
test('split multi-author bylines identify biographies before the final page',()=>{
  const list=[item('by','by',0,100),item('name','Alex Writer, and Casey Author',0,100),item('body','Main article.',0,160),item('bio','Alex Writer',1,600),item('is','is a professor.',1,600),item('morebio','Casey Author is a writer.',2,100)];
  list[0].width=14;list[1].x=60;list[3].width=60;list[4].x=105;
  const cleaned=cleanItems(list,[...pages,pages[0]]);
  assert.equal(cleaned.find(i=>i.id==='bio')?.skipped,'Author biography');
  assert.equal(cleaned.find(i=>i.id==='morebio')?.skipped,'Author biography');
});
test('subscription promotions and collapsed previews preserve surrounding body',()=>{
  const cleaned=cleanItems([item('b','Body before.',0,100),item('p','For HBR Subscribers',0,170),item('ad','Try this collection.',0,190),item('button','Show Reading List',0,210),item('after','Body after.',0,280),item('head','Exhibit title',0,350),item('preview','A truncated list...',0,380),item('icon','\ue090',0,430),item('end','Article continues.',0,500)],pages);
  assert.deepEqual(buildSentences(cleaned).map(s=>s.text),['Body before.','Body after.','Article continues.']);
});
