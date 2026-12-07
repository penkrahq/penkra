// The one native host tool is derived from its canonical contract.
import type { McpToolDefinition } from "../agentGateway/protocol.ts";
import { MCP_DEFAULT_PROTOCOL_VERSION } from "../agentGateway/protocol.ts";
import { PENKRA_MCP_SERVER_INSTRUCTIONS_MARKER } from "../agentGateway/harnessPolicy.ts";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  PENKRA_EXEC_COMMAND_NAME,
  PENKRA_EXEC_COMMAND_ZOD_SHAPE,
} from "../agentGateway/hostToolContract.ts";

export function openCodeGatewayPluginSource(definitions: ReadonlyArray<McpToolDefinition>): string {
  const definition = definitions[0];
  if (definitions.length !== 1 || definition?.name !== PENKRA_EXEC_COMMAND_NAME)
    throw new Error("The native gateway surface must match the canonical host tool.");
  const command = PENKRA_EXEC_COMMAND_ZOD_SHAPE.command;
  if (command.minLength === null)
    throw new Error("The canonical host command requires a length constraint.");
  const input = {
    type: "object",
    properties: { command: { type: "string", minLength: command.minLength, description: command.description } },
    required: ["command"],
    additionalProperties: false,
  };
  // OpenCode 2 plugin: a default export with an id and an async setup(ctx). `codemode: false`
  // keeps the tool directly callable instead of reachable only through Code Mode's `execute`.
  return `import {randomUUID} from 'node:crypto';
async function request(method,params,sessionID,signal){
  if(!sessionID)throw new Error('The native session is unavailable.');
  const response=await fetch(process.env.PENKRA_GATEWAY_URL,{
    method:'POST',signal,
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.PENKRA_GATEWAY_PROCESS_TOKEN,'x-penkra-native-session-id':sessionID},
    body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method,params})
  });
  const body=await response.json();
  if(!response.ok||body.error)throw new Error(body.error?.message||'Penkra gateway request failed ('+response.status+').');
  return body.result;
}
async function invoke(name,args,call){
  const result=await request('tools/call',{name,arguments:args},call.sessionID,call.signal);
  if(!Array.isArray(result?.content))throw new Error('Penkra gateway returned an invalid tool result.');
  const content=result.content.map(part=>{
    if(part.type==='text')return {type:'text',text:part.text};
    if(part.type==='image')return {type:'file',uri:'data:'+part.mimeType+';base64,'+part.data,mime:part.mimeType};
    if(part.type==='resource'){
      const mime=part.resource.mimeType||'application/octet-stream';
      return {type:'file',uri:'data:'+mime+';base64,'+part.resource.blob,mime,...(part.resource.name?{name:part.resource.name}:{})};
    }
    throw new Error('Penkra gateway returned an unsupported content block.');
  });
  if(result.isError)throw new Error(content.filter(part=>part.type==='text').map(part=>part.text).join('\\n'));
  return {content};
}
export default {
  id:'penkra-gateway',
  async setup(ctx){
    ctx.tool.transform(editor=>{
      editor.add({name:${JSON.stringify(definition.name)},options:{codemode:false},description:${JSON.stringify(definition.description)},input:${JSON.stringify(input)},execute:(args,call)=>invoke(${JSON.stringify(definition.name)},args,call)});
    });
    ctx.session.hook('context',async event=>{
      if(event.sessionID===undefined)return;
      // The hook can run more than once for one prompt; add the block once.
      if(event.system.some(part=>typeof part?.text==='string'&&part.text.includes(${JSON.stringify(PENKRA_MCP_SERVER_INSTRUCTIONS_MARKER)})))return;
      const result=await request('initialize',{protocolVersion:${JSON.stringify(MCP_DEFAULT_PROTOCOL_VERSION)}},event.sessionID);
      if(typeof result?.instructions!=='string')throw new Error('Penkra gateway returned no tool instructions.');
      event.system.push({type:'text',text:result.instructions});
    });
  }
};
`;
}

/** Atomic installation as an OpenCode 2 directory plugin in the managed profile. */
export async function ensureOpenCodeGatewayPlugin(
  profileRoot: string,
  definitions: ReadonlyArray<McpToolDefinition>,
): Promise<string> {
  const directory = path.join(profileRoot, "xdg-config", "opencode", "plugins", "penkra-gateway");
  const files = [
    ["index.js", openCodeGatewayPluginSource(definitions)],
    ["package.json", JSON.stringify({ name: "penkra-gateway", type: "module", main: "index.js", exports: { ".": "./index.js" } })],
  ] as const;
  await mkdir(directory, { recursive: true, mode: 0o700 });
  for (const [name, source] of files) {
    const target = path.join(directory, name);
    const previous = await readFile(target, "utf8").catch((cause: NodeJS.ErrnoException) => {
      if (cause.code === "ENOENT") return null;
      throw cause;
    });
    if (previous === source) continue;
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, source, { mode: 0o600 });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }
  return directory;
}
