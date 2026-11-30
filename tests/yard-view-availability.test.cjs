const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('utils/yard-view-availability.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
function enabled(platform,extra,native){const exports={};vm.runInNewContext(code,{exports,require:name=>name==='expo-constants'?{__esModule:true,default:{expoConfig:{extra}}}:name==='react-native'?{Platform:{OS:platform}}:{__esModule:true,default:{is3DConfigured:native}}});return exports.supportsYardView3D();}
test('installed native configuration enables 3D when Metro has no 3D keys',()=>{
 for(const platform of ['ios','android'])assert.equal(enabled(platform,{},true),true);
});
test('legacy native modules can use their own explicit platform build flag',()=>{
 assert.equal(enabled('ios',{enable3DYardViewIOS:true},undefined),true);
 assert.equal(enabled('android',{enable3DYardViewAndroid:true},undefined),true);
 assert.equal(enabled('android',{enable3DYardViewIOS:true},false),false);
});
test('unconfigured or unsupported builds do not advertise unavailable 3D',()=>{
 assert.equal(enabled('ios',{},undefined),false);
 assert.equal(enabled('android',{},false),false);
 assert.equal(enabled('web',{enable3DYardViewIOS:true,enable3DYardViewAndroid:true},true),false);
});

test('native unavailable result overrides a stale enabled configuration flag',()=>{
 assert.equal(enabled('ios',{enable3DYardViewIOS:true},false),false);
 assert.equal(enabled('android',{enable3DYardViewAndroid:true},false),false);
});
