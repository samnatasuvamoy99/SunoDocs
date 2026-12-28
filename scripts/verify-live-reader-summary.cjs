// Real chat-provider regression using owned indexed text fixtures, not PDF ingestion.
require('./register-ts.cjs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { request } = require('@playwright/test');
const { prisma } = require('../src/lib/db/prisma.ts');
const origin = 'https://sunodocs.suvamoy.online';
let userId, client;
(async () => {
  try {
    client = await request.newContext();
    const signup = await client.post(origin+'/api/auth/register',{headers:{origin},data:{name:'Reader summary verification',email:`reader_${randomUUID()}@example.invalid`,password:randomUUID()+'Aa1!'}});
    const registered=await signup.json(); assert.equal(signup.status(),201); userId=registered.data.user.id;
    const doc=await prisma.document.create({data:{userId,title:'Original RAG and Attention fixture',originalFilename:'fixture.pdf',cloudinaryPublicId:`verification-only-${randomUUID()}`,fileSizeBytes:100,pageCount:5,status:'COMPLETED'}});
    const content='RAG means Retrieval-Augmented Generation. It retrieves relevant document chunks and provides them as context before an AI model answers. RAG does not require retraining the model to use new documents. Transformers use self-attention to relate words within a sequence. Attention weights help identify which other words matter for interpreting a word.';
    const page=await prisma.documentPage.create({data:{documentId:doc.id,pageNumber:5,content,visualStatus:'FAILED'}});
    await prisma.documentChunk.create({data:{documentId:doc.id,pageId:page.id,pageNumber:5,chunkIndex:0,content}});
    await prisma.documentVisualElement.create({data:{documentId:doc.id,pageId:page.id,pageNumber:5,ordinal:0,type:'DIAGRAM',boundingBox:{x:10,y:10,width:500,height:200},description:'A RAG pipeline illustration',modelUsed:'legacy-fixture',processingMetadata:{}}});
    for(const question of ['Give me important points','Explain RAG']) {
      const response=await client.post(origin+'/api/chat',{headers:{origin},timeout:180000,data:{documentId:doc.id,currentPage:5,question,language:'en-IN'}});
      const result=await response.json(); assert.equal(response.status(),200,JSON.stringify(result.error));
      assert.match(result.data.message.content,/RAG|retriev/i,`Expected a grounded RAG answer: ${JSON.stringify(result.data.message.content)}`);
      assert.doesNotMatch(result.data.message.content,/not enough verified visual evidence/i);
      assert.ok(result.data.sources.length>0);
      assert.ok(result.data.sources.every(source=>source.documentId===doc.id && source.pageNumber===5));
      console.log(JSON.stringify({question,passed:true,citedPages:result.data.sources.map(source=>source.pageNumber)}));
    }
  } finally {
    if(userId) await prisma.user.delete({where:{id:userId}});
    await client?.dispose(); await prisma.$disconnect();
  }
})().catch(error=>{console.error(error.message.split('\n')[0]);process.exitCode=1;});
