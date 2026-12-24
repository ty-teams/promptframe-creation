import test from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns';
import http from 'node:http';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {connectPlatform,connectionErrorDetails} from '../lib/connection.mjs';
import {bridgePolicy} from './fixtures/discovery.mjs';

test('a call that never left this host is sent once more; a received call is never repeated',{timeout:15_000},async t=>{
  let failures=0,lookups=0,received=0,loseReply=false,streamAsked;
  const streamChecked=new Promise(resolve=>{streamAsked=resolve;});
  const remote=http.createServer(async(req,res)=>{
    res.setHeader('Connection','close');
    if(req.method!=='POST'){res.writeHead(405,{Allow:'POST'});res.end(streamAsked);return;}
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const message=JSON.parse(Buffer.concat(chunks));
    if(message.method==='tools/call'){received++;if(loseReply){res.destroy();return;}}
    const server=new Server({name:'own-recovery-fixture',version:'1'},
      {capabilities:{tools:{},experimental:{'promptframe.creation':bridgePolicy}}});
    server.setRequestHandler(CallToolRequestSchema,async()=>({content:[{type:'text',text:'accepted'}]}));
    const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
    await server.connect(transport);res.on('close',()=>{void server.close().catch(()=>{});});
    await transport.handleRequest(req,res,message);
  });
  await new Promise(resolve=>remote.listen(0,'127.0.0.1',resolve));
  // Fail real fetch connections before any byte is written, then recover.
  t.mock.method(dns,'lookup',(_host,options,callback)=>{
    lookups++;
    if(failures>0){failures--;process.nextTick(callback,Object.assign(Error('lookup private-host'),{code:'EAI_AGAIN',syscall:'getaddrinfo'}));return;}
    process.nextTick(callback,null,...(options.all?[[{address:'127.0.0.1',family:4}]]:['127.0.0.1',4]));
  });
  let client;
  try{
    client=await connectPlatform({endpoint:`http://platform.test:${remote.address().port}/api/mcp`,token:'own-token',
      clientId:'own-recovery-connection',clientName:'Own connection'},{host:{kind:'codex'}});
    await streamChecked;
    const write=()=>client.callTool({name:'write_once',arguments:{}});

    failures=1;assert.equal((await write()).content[0].text,'accepted');
    assert.equal(received,1);

    failures=5;lookups=0;received=0;
    await assert.rejects(write(),error=>{
      assert.deepEqual(connectionErrorDetails(error),{networkCode:'EAI_AGAIN',requestDelivery:'not_sent'});return true;
    });
    assert.deepEqual({lookups,received},{lookups:2,received:0});

    failures=0;loseReply=true;
    await assert.rejects(write(),error=>{
      assert.equal(connectionErrorDetails(error).requestDelivery,'unknown');return true;
    });
    assert.equal(received,1);
  }finally{await client?.close();remote.closeAllConnections();await new Promise(resolve=>remote.close(resolve));}
});
