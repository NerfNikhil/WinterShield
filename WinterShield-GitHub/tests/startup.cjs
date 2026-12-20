const fs=require("fs"),vm=require("vm"),assert=require("assert");
const code=fs.readFileSync("web/ui.js","utf8");
const fields={};
const ctx={AbortSignal,sessionStorage:{},location:{}, 
 $:s=>fields[s]??={replaceChildren(){}},
 render(){ctx.loaded=true},fetch:async()=>({ok:true,status:200,json:async()=>ctx.reply})};
vm.createContext(ctx);
vm.runInContext('let state;'+code.slice(code.indexOf('async function api('),code.indexOf('async function update(')),ctx);
(async()=>{
 const good={rev:'0',settings:{temp:5,beds:[]},plan:{rows:[]},places:[]};
 for(const reply of [good,{statusCode:200,body:JSON.stringify(good)},JSON.stringify(good)]){
  ctx.loaded=false;ctx.reply=reply;await ctx.startup();assert(ctx.loaded)
 }
 for(const reply of [{},{errorMessage:'Lambda exception'},null,{statusCode:503,body:'{"error":"offline"}'}]){
  ctx.loaded=false;ctx.reply=reply;await ctx.startup();assert(!ctx.loaded);assert(fields['#diagnostic'].textContent);assert(fields['#retry'].onclick)
 }
 console.log("Startup checks passed");
})().catch(e=>{console.error(e);process.exit(1)});
