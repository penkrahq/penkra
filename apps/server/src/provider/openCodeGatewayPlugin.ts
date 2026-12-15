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

// Penkra decides where a thread's session runs. OpenCode 2.x gives the agent a built-in tool
// that moves its own session to another directory (and prompts it to after creating a
// worktree); once that directory is deleted, every prompt to the session fails. Penkra's
// plugin removes it. Shared with the real-binary contract, which checks it on 2.5.1.
export const OPENCODE_REMOVED_TOOL_IDS = ["opencode_session_move"] as const;
export const OPENCODE_REMOVE_TOOLS_SOURCE = `for(const id of ${JSON.stringify(OPENCODE_REMOVED_TOOL_IDS)})tools.remove(id);`;

export function openCodeGatewayPluginSource(definitions: ReadonlyArray<McpToolDefinition>): string {
  const definition = definitions[0];
  if (definitions.length !== 1 || definition?.name !== PENKRA_EXEC_COMMAND_NAME)
    throw new Error("The native gateway surface must match the canonical host tool.");
  const command = PENKRA_EXEC_COMMAND_ZOD_SHAPE.command;
  if (command.minLength === null)
    throw new Error("The canonical host command requires a length constraint.");
  const input = JSON.stringify({
    type: "object",
    properties: {
      command: { type: "string", minLength: command.minLength, description: command.description },
    },
    required: ["command"],
    additionalProperties: false,
  });
  // OpenCode 2.x plugin: a default export `{ id, setup }`; tools through `tool.transform`,
  // system instructions through the `context` session hook.
  return `import {randomUUID} from 'node:crypto';
async function request(method,params,sessionID,signal){
  if(!sessionID)throw new Error('The native session is unavailable.');
  const response=await fetch(process.env.PENKRA_GATEWAY_URL,{
    method:'POST',...(signal?{signal}:{}),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.PENKRA_GATEWAY_PROCESS_TOKEN,'x-penkra-native-session-id':sessionID},
    body:JSON.stringify({jsonrpc:'2.0',id:randomUUID(),method,params})
  });
  const body=await response.json();
  if(!response.ok||body.error)throw new Error(body.error?.message||'Penkra gateway request failed ('+response.status+').');
  return body.result;
}
async function invoke(name,args,context){
  const result=await request('tools/call',{name,arguments:args},context.sessionID,context.signal);
  if(!Array.isArray(result?.content))throw new Error('Penkra gateway returned an invalid tool result.');
  const output=result.content.filter(part=>part.type==='text').map(part=>part.text).join('\\n');
  if(result.isError)throw new Error(output);
  const files=result.content.flatMap(part=>{
    if(part.type==='text')return [];
    if(part.type==='image')return [{type:'file',mime:part.mimeType,uri:'data:'+part.mimeType+';base64,'+part.data}];
    if(part.type==='resource'){
      const mime=part.resource.mimeType||'application/octet-stream';
      return [{type:'file',mime,uri:'data:'+mime+';base64,'+part.resource.blob,...(part.resource.name?{name:part.resource.name}:{})}];
    }
    throw new Error('Penkra gateway returned an unsupported content block.');
  });
  return {content:[{type:'text',text:output},...files]};
}
const MARKER=${JSON.stringify(PENKRA_MCP_SERVER_INSTRUCTIONS_MARKER)};
const instructionsBySession=new Map();
async function instructions(sessionID){
  let pending=instructionsBySession.get(sessionID);
  if(!pending){
    pending=request('initialize',{protocolVersion:${JSON.stringify(MCP_DEFAULT_PROTOCOL_VERSION)}},sessionID).then(result=>{
      if(typeof result?.instructions!=='string')throw new Error('Penkra gateway returned no tool instructions.');
      return result.instructions;
    });
    pending.catch(()=>instructionsBySession.delete(sessionID));
    instructionsBySession.set(sessionID,pending);
  }
  return pending;
}
export default {
  id:'penkra-gateway',
  setup:async(ctx)=>{
    await ctx.tool.transform(tools=>{${OPENCODE_REMOVE_TOOLS_SOURCE}});
    await ctx.tool.transform(tools=>tools.add({
      name:${JSON.stringify(definition.name)},
      description:${JSON.stringify(definition.description)},
      input:${input},
      execute:(args,context)=>invoke(${JSON.stringify(definition.name)},args,context),
      // A direct tool, not one reached through Code Mode's search/execute.
      options:{codemode:false},
    }));
    await ctx.session.hook('context',async(request)=>{
      if(request.sessionID===undefined)return;
      // The hook can run more than once for one request; add the block once.
      if(request.system.some(part=>typeof part?.text==='string'&&part.text.includes(MARKER)))return;
      request.system.push({type:'text',text:await instructions(request.sessionID)});
    });
  },
};
`;
}

/** Atomic installation in the managed profile's native plugin/dependency tree. */
export async function ensureOpenCodeGatewayPlugin(
  profileRoot: string,
  definitions: ReadonlyArray<McpToolDefinition>,
): Promise<string> {
  const target = path.join(profileRoot, "xdg-config", "opencode", "plugins", "penkra-gateway.js");
  const source = openCodeGatewayPluginSource(definitions);
  const previous = await readFile(target, "utf8").catch((cause: NodeJS.ErrnoException) => {
    if (cause.code === "ENOENT") return null;
    throw cause;
  });
  if (previous === source) return target;
  await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, source, { mode: 0o600 });
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
  return target;
}
