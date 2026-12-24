import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {CallToolRequestSchema,ListToolsRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {writeCredentials} from '../lib/credentials.mjs';
import {credentials,wire,result,threadA,bridgePolicy} from './fixtures/discovery.mjs';

test('built package uploads a selected image through real MCP stdio/HTTP with direct object bytes and exits normally', {timeout:15_000},async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'creation-local-mcp-')),config=path.join(root,'credentials.json');
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=','base64');
  const selected=path.join(root,'selected.png');await writeFile(selected,bytes);
  const token='pf_create_'+'j'.repeat(43);
  let session,part,putCount=0,controls=[],dropFirstControlRead=true;
  const remote=http.createServer(async(req,res)=>{
    if(req.url==='/part'){
      assert.equal(req.method,'PUT');assert.equal(req.headers.authorization,undefined);
      const chunks=[];for await(const chunk of req)chunks.push(chunk);assert.deepEqual(Buffer.concat(chunks),bytes);
      putCount++;part={partNumber:1,etag:'"own-receipt"',sizeBytes:bytes.length};res.writeHead(200,{etag:part.etag});res.end();return;
    }
    if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});res.end();return;}
    assert.equal(req.headers.authorization,'Bearer '+token);
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const message=JSON.parse(Buffer.concat(chunks));
    if(dropFirstControlRead&&message.method==='tools/call'&&message.params.name==='read_work'){
      dropFirstControlRead=false;res.destroy();return;
    }
    const server=new Server({name:'own-upload-platform',version:'1'},
      {capabilities:{tools:{},experimental:{'promptframe.creation':bridgePolicy}}});
    server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[
      {name:'read_work',inputSchema:{type:'object',properties:{}},_meta:{'promptframe.access':'independent-read','promptframe.role':'control-read'}},
      {name:'upload_selected_file',inputSchema:{type:'object',properties:{transfer:{type:'object'}}},
        _meta:{'promptframe.access':'controlled','promptframe.localFileUpload':{contractVersion:'creation-local-file-upload/v1',
          inputSchema:{type:'object',properties:{projectId:{type:'string'},sessionId:{type:'string'},action:{type:'string'},
            filePath:{type:'string'},idempotencyKey:{type:'string'}}}}}},
    ]}));
    server.setRequestHandler(CallToolRequestSchema,async message=>{
      const params=message.params;assert.ok(!JSON.stringify(params).includes(selected));
      let body={};
      if(params.arguments.transfer){const request=params.arguments.transfer;controls.push(request.action);
        if(request.action==='create'){
          session={...request.request,scope:{projectId:'own-project',sessionId:'own-work'},uploadId:'original-upload',assetId:'original-asset',
            state:'authorized',partCount:1,partSizeBytes:5*1024*1024,expiresAt:new Date(Date.now()+1800000).toISOString()};
        }
        if(['create','resume'].includes(request.action))body={success:true,authorization:{contractVersion:'direct-object-upload.v2',session,
          uploadedParts:part?[part]:[],grants:part?[]:[{uploadId:session.uploadId,assetId:session.assetId,partNumber:1,method:'PUT',
            url:'http://127.0.0.1:'+remote.address().port+'/part',expiresAt:new Date(Date.now()+60000).toISOString(),requiredHeaders:{}}]}};
        if(request.action==='complete'){assert.deepEqual(request.request.parts,[part]);session.state='finalized';body={success:true,session,jobId:'direct-upload:original-upload'};}
        if(request.action==='inspect')body={success:true,session};
        if(request.action==='derivation')body={success:true,status:'ready',uploadId:session.uploadId,assetId:session.assetId,jobId:'direct-upload:original-upload'};
      }
      return result(body,wire(params,{editor:{kind:'web'}}));
    });
    const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    await server.connect(transport);res.on('close',()=>{void server.close().catch(()=>{});});
    await transport.handleRequest(req,res,message);
  });
  const client=new Client({name:'own-upload-host',version:'1'}),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  let transport,exit;
  try{
    await new Promise(resolve=>remote.listen(0,'127.0.0.1',resolve));
    await writeCredentials({...credentials,version:1,token,clientName:'Own upload host',createdAt:new Date().toISOString(),endpoint:'http://127.0.0.1:'+remote.address().port+'/api/mcp'},config);
    const rootSource=fileURLToPath(new URL('..',import.meta.url));
    transport=new StdioClientTransport({command:process.execPath,args:[path.join(rootSource,'bin/promptframe-creation.mjs'),'bridge','--host','codex'],
      env:{...process.env,PROMPTFRAME_CREATION_CONFIG:config},stderr:'pipe'});
    await client.connect(transport);
    const subprocess=transport._process;
    if(subprocess)exit=new Promise(resolve=>subprocess.once('exit',(code,signal)=>resolve({code,signal})));
    const listed=await client.listTools();assert.ok(listed.tools.find(t=>t.name==='upload_selected_file').inputSchema.properties.filePath);
    const call=action=>client.callTool({name:'upload_selected_file',arguments:{projectId:'own-project',sessionId:'own-work',action,
      idempotencyKey:'own-upload-stable',...(action==='upload'?{filePath:selected}:{})},_meta:{threadId:threadA}});
    const unresolved=await call('upload');
    assert.equal(unresolved.isError,true);
    const {networkCode,...reported}=JSON.parse(unresolved.content[0].text);
    assert.match(networkCode,/^(?:UND_ERR_SOCKET|ECONNRESET)$/);
    assert.deepEqual(reported,{success:false,errorCode:'creation.connection_unresolved',requestDelivery:'unknown',
      action:'read_original_task_or_retry_same_idempotency_key'});
    assert.deepEqual([putCount,controls.length],[0,0]);
    assert.equal(JSON.parse((await call('upload')).content[0].text).uploadId,'original-upload');
    let value;for(let i=0;i<100;i++){value=JSON.parse((await call('status')).content[0].text);if(value.status==='ready')break;await wait(10);}
    assert.equal(value.status,'ready');assert.equal(value.assetId,'original-asset');assert.equal(putCount,1);
    assert.equal(controls.filter(x=>x==='create').length,1);assert.equal(controls.filter(x=>x==='complete').length,1);
    await client.close();if(exit)assert.deepEqual(await exit,{code:0,signal:null});
  }finally{await client.close();await new Promise(resolve=>remote.close(resolve));await rm(root,{recursive:true,force:true});}
});

test('original upload survives a bridge restart and distinguishes known absence, a lost ACK and unknown custody',
  {timeout:45_000}, async t => {
    for (const fault of ['not-dispatched','part-ack-lost','part-unknown','create-ack-lost','create-control-unconfirmed']) {
      await t.test(fault, {timeout:10_000}, async () => {
        const directory = await mkdtemp(path.join(tmpdir(),'creation-resume-mcp-'));
        const config = path.join(directory,'credentials.json');
        const selected = path.join(directory,'selected.png');
        const bytes = Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(5 * 1024 * 1024,0x67)]);
        const digest = 'sha256:'+createHash('sha256').update(bytes).digest('hex');
        const token = 'pf_create_'+'j'.repeat(43);
        const uploadId = 'original-upload', assetId = 'original-asset';
        const scope = {projectId:'own-project',sessionId:'own-work'};
        const idempotencyKey = 'own-stable-upload';
        const uploaded = new Map(), controls = [], puts = [];
        let session, hiddenPart, sessionCount = 0, readyDigest;
        const createFailure = fault.startsWith('create-');
        let reveal = !createFailure;
        let client;
        let serverFailure;
        async function handle(req,res) {
          const match = /^\/part\/(1|2)$/.exec(req.url);
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const body = Buffer.concat(chunks);
          if (match) {
            const number = Number(match[1]);
            assert.equal(req.method,'PUT');
            assert.equal(req.headers.authorization,undefined);
            assert.deepEqual(body,bytes.subarray((number-1) * session.partSizeBytes,number * session.partSizeBytes));
            puts.push(number);
            const part = {receipt:{partNumber:number,etag:`"owned-${number}"`,sizeBytes:body.length},body};
            if (number === 1 && fault === 'part-unknown' && !hiddenPart) {
              hiddenPart = part;
              res.destroy();
              return;
            }
            uploaded.set(number,part);
            if (number === 1 && fault === 'part-ack-lost') { res.destroy(); return; }
            res.writeHead(200,{etag:part.receipt.etag});res.end();
            return;
          }
          if (req.method !== 'POST') { res.writeHead(405,{Allow:'POST'});res.end();return; }
          assert.equal(req.headers.authorization,'Bearer '+token);
          const message=JSON.parse(body);
          assert(!JSON.stringify(message).includes(selected));
          const server=new Server({name:'owned-resume-platform',version:'1'},
            {capabilities:{tools:{},experimental:{'promptframe.creation':bridgePolicy}}});
          server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[
            {name:'read_work',inputSchema:{type:'object',properties:{}},_meta:{'promptframe.access':'independent-read','promptframe.role':'control-read'}},
            {name:'upload_selected_file',inputSchema:{type:'object',properties:{transfer:{type:'object'}}},
              _meta:{'promptframe.access':'controlled','promptframe.localFileUpload':{contractVersion:'creation-local-file-upload/v1',
                inputSchema:{type:'object',properties:{projectId:{type:'string'},sessionId:{type:'string'},action:{type:'string'},
                  filePath:{type:'string'},idempotencyKey:{type:'string'}}}}}},
          ]}));
          server.setRequestHandler(CallToolRequestSchema,async({params})=>{
            const transfer=params.arguments.transfer;
            if (params.name==='read_work') return result({},wire(params,{editor:{kind:'web'}}));
            controls.push(transfer.action);
            let reply;
            switch(transfer.action){
              case 'create':
                assert.equal(++sessionCount,1);
                assert.equal(transfer.request.expectedChecksum,digest);
                session={...transfer.request,scope,uploadId,assetId,state:'authorized',partCount:2,
                  partSizeBytes:5*1024*1024,expiresAt:new Date(Date.now()+1800000).toISOString()};
                createRequest=transfer.request;
                if(fault==='create-ack-lost'){res.destroy();return result({},wire(params,{editor:{kind:'web'}}));}
                if(fault==='create-control-unconfirmed')return result({success:false},wire(params,{editor:{kind:'web'}}));
                break;
              case 'inspect_create':
                assert.deepEqual(transfer.request,createRequest);
                reply={success:true,found:reveal,idempotencyKey:session.idempotencyKey,observedAt:new Date().toISOString(),...(reveal?{session}:{})};
                break;
              case 'inspect':
              case 'resume':
                assert.equal(transfer.uploadId,uploadId);
                reply={success:true,session};
                break;
              case 'complete': {
                assert.equal(transfer.request.uploadId,uploadId);
                assert.deepEqual(transfer.request.parts,[uploaded.get(1)?.receipt,uploaded.get(2)?.receipt]);
                readyDigest='sha256:'+createHash('sha256').update(Buffer.concat([uploaded.get(1).body,uploaded.get(2).body])).digest('hex');
                assert.equal(readyDigest,digest);
                session.state='finalized';
                reply={success:true,session,jobId:'direct-upload:'+uploadId};
                break;
              }
              case 'derivation':
                reply={success:true,status:'ready',uploadId,assetId,jobId:'direct-upload:'+uploadId};
                break;
              default: assert.fail('unexpected transfer control');
            }
            if(['create','resume'].includes(transfer.action)){
              reply={success:true,authorization:{contractVersion:'direct-object-upload.v2',session,
                uploadedParts:[...uploaded.values()].map(part=>part.receipt),grants:[1,2].filter(number=>!uploaded.has(number)).map(number=>({
                  uploadId,assetId,partNumber:number,method:'PUT',url:'http://127.0.0.1:'+remote.address().port+'/part/'+number,
                  expiresAt:new Date(Date.now()+(fault==='not-dispatched'&&transfer.action==='create'?-1000:60000)).toISOString(),requiredHeaders:{},
                }))}};
            }
            return result(reply,wire(params,{editor:{kind:'web'}}));
          });
          const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
          await server.connect(transport);res.on('close',()=>{void server.close().catch(()=>{});});
          await transport.handleRequest(req,res,message);
        }
        let createRequest;
        const remote=http.createServer((req,res)=>{void handle(req,res).catch(error=>{serverFailure=error;res.destroy();});});
        try {
          await writeFile(selected,bytes);
          await new Promise(resolve=>remote.listen(0,'127.0.0.1',resolve));
          await writeCredentials({...credentials,version:1,token,clientName:'Owned upload recovery',createdAt:new Date().toISOString(),
            endpoint:'http://127.0.0.1:'+remote.address().port+'/api/mcp'},config);
          const binary=fileURLToPath(new URL('../bin/promptframe-creation.mjs',import.meta.url));
          const open=async()=>{
            client=new Client({name:'owned-resume-host',version:'1'});
            await client.connect(new StdioClientTransport({command:process.execPath,args:[binary,'bridge','--host','codex'],
              env:{...process.env,PROMPTFRAME_CREATION_CONFIG:config,PROMPTFRAME_ACCOUNT_DIRECTORY:path.join(directory,'accounts')},stderr:'pipe'}));
          };
          const call=async(action,file=false)=>{
            const reply=await client.callTool({name:'upload_selected_file',arguments:{...scope,action,idempotencyKey,
              ...(file?{filePath:selected}:{})},_meta:{threadId:threadA}});
            if(serverFailure)throw serverFailure;
            return JSON.parse(reply.content[0].text);
          };
          const expectStatus=async(status)=>{
            let last;
            for(let retry=0;retry<100;retry++){
              last=await call('status');
              if(last.status===status&&!last.transport?.activeInThisBridge)return last;
              await new Promise(resolve=>setTimeout(resolve,20));
            }
            assert.equal(last?.status,status);
            assert.fail('transfer did not settle');
          };
          await open();
          const first=await call('upload',true);
          if(createFailure){
            assert.equal(first.errorCode,fault==='create-ack-lost'?'creation.connection_unresolved':'creation.local_upload.control_unconfirmed');
            assert.equal((await call('upload',true)).status,'creation_unconfirmed');
            assert.deepEqual(puts,[]);
            assert.equal(controls.filter(c=>c==='create').length,1);
            reveal=true;
          } else {
            assert.equal(first.uploadId,uploadId);
            const paused=await expectStatus('paused');
            assert.match(paused.errorCode,fault==='not-dispatched'?/grant_expired/:/part_transfer_unconfirmed/);
            assert.deepEqual(puts,fault==='not-dispatched'?[]:[1]);
          }
          await client.close();
          await open();
          if(fault==='part-unknown'){
            await call('resume',true);
            assert.match((await expectStatus('paused')).errorCode,/part_effect_unconfirmed_observe_original/);
            assert.deepEqual(puts,[1]);
            assert.equal(controls.filter(c=>c==='complete').length,0);
            uploaded.set(1,hiddenPart);
          }
          const resumed=await call('resume',true);
          assert.equal(resumed.uploadId,uploadId);
          const finished=await expectStatus('ready');
          assert.equal(finished.assetId,assetId);
          assert.equal(finished.file.checksum,digest);
          assert.equal(readyDigest,digest);
          assert.deepEqual(puts,[1,2]);
          assert.equal(sessionCount,1);
          assert.equal(controls.filter(c=>c==='create').length,1);
          assert.equal(controls.filter(c=>c==='complete').length,1);
        } finally {
          await client?.close();
          await new Promise(resolve=>{remote.close(resolve);remote.closeAllConnections();});
          await rm(directory,{recursive:true,force:true});
        }
      });
    }
  });
