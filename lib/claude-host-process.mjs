import {readFile,readlink,stat} from 'node:fs/promises';
import path from 'node:path';
import {homedir} from 'node:os';
import {createHash} from 'node:crypto';
import {CreationClientError} from './credentials.mjs';

const extensionRoots=['.vscode-server','.cursor-server'];
const cliRoots=['.claude/remote/ccd-cli','.local/share/claude/versions'];
const extensionBuild=/^anthropic\.claude-code-[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$/u;
function trustedClaudeExecutable(executable,home){
 if(cliRoots.some(root=>path.dirname(executable)===path.join(home,root)))return true;
 return extensionRoots.some(root=>{
  const relative=path.relative(path.join(home,root,'extensions'),executable).split(path.sep);
  return relative.length===4&&extensionBuild.test(relative[0])
    &&relative[1]==='resources'&&relative[2]==='native-binary'&&relative[3]==='claude';
 });
}
class ClaudeHostIdentityError extends CreationClientError{
 constructor(code,details){super('creation.'+code);this.details=details;}
}
export const claudeHostIdentityErrorDetails=error=>error instanceof ClaudeHostIdentityError?error.details:undefined;
export const claudeIdentityUnavailable=()=>new ClaudeHostIdentityError('host_identity_unavailable',{
 message:'请执行 /clear 或重新启动或恢复 Claude Code 会话，以记录当前会话身份。/compact 不会创建身份。',
});
function untrustedClaudeExecutable(executable,home){
 return new ClaudeHostIdentityError('host_executable_untrusted',{
  executable,
  trustedLocations:[...cliRoots.map(root=>path.join(home,root)+'/*'),
    ...extensionRoots.map(root=>path.join(home,root,'extensions','anthropic.claude-code-*/resources/native-binary/claude'))],
  message:'请从标准 Claude Code 安装或支持的 VS Code、Cursor 扩展启动或恢复会话，然后重新连接。',
 });
}

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const bounded=async file=>{const value=await readFile(file);if(value.length>65536)throw Error('host_process_invalid');return value;};
export async function processBirth(pid){
 const data=(await bounded(`/proc/${pid}/stat`)).toString(),end=data.lastIndexOf(')'),fields=data.slice(end+2).split(' ');
 if(end<0||fields.length<20||!/^\d+$/.test(fields[19]))throw Error('host_process_invalid');
 const info=await stat(`/proc/${pid}`),exe=await stat(`/proc/${pid}/exe`),name=await readlink(`/proc/${pid}/exe`);
 return{pid,ppid:Number(fields[1]),birth:fields[19],uid:info.uid,device:exe.dev,inode:exe.ino,exe:name};
}
/** Find the actual native CLI ancestor, including shell/relay intermediaries.
 * A process name or a bare parent PID never establishes this association. */
export async function claudeHostProcess({pid=process.pid,env=process.env,home=homedir(),readBirth=processBirth,
 readExecutable=stat,readBoot=async()=>(await bounded('/proc/sys/kernel/random/boot_id')).toString().trim(),purpose='bridge',onUntrusted,
 entryFile=process.argv[1],readCommand=async pid=>(await bounded(`/proc/${pid}/cmdline`)).toString().split('\0')}={}){
 if(process.platform!=='linux'||env.CLAUDECODE!=='1')return null;
 try{
  const uid=process.getuid(),boot=await readBoot();
  let child=await readBirth(pid),untrusted;const visited=new Set();
  for(let depth=0;depth<32&&child.ppid>1;depth++){
   if(visited.has(child.ppid))return null;visited.add(child.ppid);
   let host;
   try{host=await readBirth(child.ppid);}
   catch(error){
    // WSL ancestors owned by root may hide /proc/<pid>/exe. Keep the
    // diagnostic for the same-UID native Claude already observed below it.
    if(untrusted&&error?.code==='EACCES')break;
    throw error;
   }
   if(trustedClaudeExecutable(host.exe,home)){
    const executable=await readExecutable(host.exe);
    if(host.uid!==uid||![uid,0].includes(executable.uid)||!executable.isFile()||(executable.mode&0o022)
     ||host.inode!==executable.ino||host.device!==executable.dev){
     onUntrusted?.(untrustedClaudeExecutable(host.exe,home));return null;
    }
    if(purpose==='hook'){
     const command=await readCommand(child.pid);
     if(!entryFile||!command.some(arg=>arg.includes(entryFile))
      ||!command.some(arg=>arg==='claude-host-hook'||arg.includes(' claude-host-hook')))return null;
    }
    const binding={pid:host.pid,birth:host.birth,uid,device:host.device,inode:host.inode,exe:host.exe,boot};
    const digest=hash(binding);
    return{binding,digest,eventOrder:{birth:child.birth,pid:child.pid},async isCurrent(){
     try{const current=await readBirth(binding.pid);return current.birth===binding.birth&&current.uid===uid
      &&current.device===binding.device&&current.inode===binding.inode&&current.exe===binding.exe
      &&await readBoot()===boot;}catch{return false;}
    }};
   }
   // A recognizable native ancestor can explain a failure. It never grants
   // write authority outside the verified paths and executable checks above.
   if(host.uid===uid&&/^(?:claude(?:-code)?(?:[-.][a-zA-Z0-9.-]+)?|[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?)$/u.test(path.basename(host.exe)))
    untrusted??=host.exe;
   child=host;
  }
  if(untrusted)onUntrusted?.(untrustedClaudeExecutable(untrusted,home));
 }catch{}
 return null;
}
