// Resolve actual Three r170 shader hooks, includes, prefixes and light loops.
// No rendering is claimed here. Feed the returned sources to compile-glsl-egl.py.
import * as T from 'three';
import {WebGLProgram} from 'three/src/renderers/webgl/WebGLProgram.js';

export function getMaterialShaderSources(material,options={}){
 const object=options.object||{},geometry=object.geometry,shaderID=material.isMeshPhysicalMaterial?'physical':material.isMeshStandardMaterial?'standard':material.isMeshDepthMaterial?'depth':material.isMeshDistanceMaterial?'distanceRGBA':material.isMeshBasicMaterial?'basic':material.isMeshLambertMaterial?'lambert':material.isShaderMaterial?null:null;
 if(!shaderID&&!material.isShaderMaterial)throw new Error('Unsupported audit material '+material.type);
 const lib=shaderID?T.ShaderLib[shaderID]:material,shader={uniforms:T.UniformsUtils.clone(lib.uniforms||{}),vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader};
 material.onBeforeCompile?.(shader,{});
 const captured={},gl={VERTEX_SHADER:0x8b31,FRAGMENT_SHADER:0x8b30,createProgram:()=>({}),createShader:type=>({type}),shaderSource:(s,code)=>{captured[s.type===0x8b31?'vertex':'fragment']=code;},compileShader:()=>{},attachShader:()=>{},linkProgram:()=>{},bindAttribLocation:()=>{},deleteProgram:()=>{}};
 const parameters={
  shaderType:material.type,shaderName:material.name?.replace(/[^a-zA-Z0-9_]/g,'_')||'audit',defines:material.defines||{},vertexShader:shader.vertexShader,fragmentShader:shader.fragmentShader,
  isRawShaderMaterial:!!material.isRawShaderMaterial,glslVersion:material.glslVersion,precision:'highp',outputColorSpace:T.SRGBColorSpace,toneMapping:material.toneMapped?T.ACESFilmicToneMapping:T.NoToneMapping,
  envMapCubeUVHeight:null,flatShading:!!material.flatShading,skinning:!!object.isSkinnedMesh,instancing:!!object.isInstancedMesh,instancingColor:!!object.instanceColor,vertexColors:!!material.vertexColors,vertexAlphas:!!material.vertexColors&&geometry?.attributes.color?.itemSize===4,vertexTangents:!!geometry?.attributes.tangent,
  doubleSided:material.side===T.DoubleSide,flipSided:material.side===T.BackSide,opaque:!material.transparent&&material.blending===T.NormalBlending,alphaTest:material.alphaTest>0,alphaHash:!!material.alphaHash,
  normalMapTangentSpace:!!material.normalMap&&material.normalMapType===T.TangentSpaceNormalMap,normalMapObjectSpace:!!material.normalMap&&material.normalMapType===T.ObjectSpaceNormalMap,anisotropy:material.anisotropy>0,clearcoat:material.clearcoat>0,sheen:material.sheen>0,iridescence:material.iridescence>0,transmission:material.transmission>0,
  useFog:material.fog!==false,fog:true,fogExp2:true,shadowMapEnabled:true,shadowMapType:T.PCFSoftShadowMap,
  numDirLights:1,numHemiLights:1,numPointLights:0,numSpotLights:0,numRectAreaLights:0,numLightProbes:0,numDirLightShadows:1,numPointLightShadows:0,numSpotLightShadows:0,numSpotLightMaps:0,numSpotLightShadowsWithMaps:0,numClippingPlanes:0,numClipIntersection:0,
  useDepthPacking:!!material.isMeshDepthMaterial,depthPacking:material.depthPacking||T.BasicDepthPacking,rendererExtensionParallelShaderCompile:false,
  ...options
 };
 delete parameters.object;
 for(const key of['map','normalMap','roughnessMap','metalnessMap','alphaMap','bumpMap','emissiveMap','aoMap','lightMap','displacementMap','clearcoatMap','clearcoatNormalMap','clearcoatRoughnessMap','anisotropyMap','specularMap','specularColorMap','specularIntensityMap','transmissionMap','thicknessMap']){parameters[key]=!!material[key];if(material[key])parameters[key+'Uv']=material[key].channel?'uv'+material[key].channel:'uv';}
 for(const index of[1,2,3])parameters['vertexUv'+index+'s']=!!geometry?.attributes['uv'+index];
 const program=new WebGLProgram({getContext:()=>gl,debug:{checkShaderErrors:false}},'software-shader-audit',parameters,{releaseStatesOfProgram:()=>{}});program.destroy();
 const customUniforms={};for(const[name,entry]of Object.entries(shader.uniforms)){if(!/^hinako/i.test(name))continue;const value=entry.value;if(typeof value==='number'||typeof value==='boolean')customUniforms[name]=value;else if(value?.toArray&&!value.isTexture)customUniforms[name]=value.toArray();else if(Array.isArray(value))customUniforms[name]=value;}
 return{name:options.name||material.name||material.type,type:material.type,shaderID,vertex:captured.vertex,fragment:captured.fragment,customUniforms,features:{skinning:parameters.skinning,instancing:parameters.instancing,normalMap:parameters.normalMap,vertexColors:parameters.vertexColors,anisotropy:parameters.anisotropy,shadowMap:parameters.shadowMapEnabled}};
}
