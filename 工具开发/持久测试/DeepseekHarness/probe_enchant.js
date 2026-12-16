const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT='voxelcraft';
const ctx=vm.createContext({console});
for (const f of ['util.js','blocks.js','items.js','enchant.js']) vm.runInContext(fs.readFileSync(path.join(ROOT,'js',f),'utf8'),ctx,{filename:f});
const VC=ctx.VC;
for (const id of ['IRON_SWORD','IRON_PICKAXE','IRON_CHESTPLATE','DIAMOND_AXE','BOW']) {
  const st=VC.Items.makeStack(VC.Items.ID[id],1);
  let crash0=0,crashN=0;
  try{ VC.Enchant.optionsFor(1,st);}catch(e){crash0++;}
  for(let s=1;s<=200;s++){ try{VC.Enchant.optionsFor(s,st);}catch(e){crashN++;} }
  console.log(id, 'seed1 crash:', !!crash0, ' 200 seeds crashed:', crashN);
}
console.log('TYPES:',Object.keys(VC.Enchant.TYPES).join(','));
