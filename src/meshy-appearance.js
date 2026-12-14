/* Reference-guided finishing of the Meshy character. No topology, UV or rig changes. */
(function () {
  'use strict';
  const handles = new WeakMap();
  // Linear-light gains. The neutral body map has lighter, cooler skin than
  // the face map. The graft also uses these gains on its sampled neck ring.
  const neckTint = [.926, .614, .581];

  // One 64 KiB normal/roughness tile per rider. Anchor it in rest space,
  // filter with mipmaps while moving and reuse it across both detail levels.
  const surfaces = new WeakMap();
  function skinSurface(T, owner) {
    if (surfaces.has(owner)) return surfaces.get(owner).map;
    const size=128, pixels=new Uint8Array(size*size*4), field=new Float32Array(size*size);
    const rowMask=size-1, tileMask=field.length-1;
    let seed=4991;
    function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    for(let k=0;k<field.length;k++) field[k]=random();
    for(let k=0;k<field.length;k++){
      // Central differences wrap at tile boundaries. B controls roughness,
      // A carries the much fainter pigment variation.
      const left=(k&~rowMask)|((k-1)&rowMask),right=(k&~rowMask)|((k+1)&rowMask);
      const above=(k-size)&tileMask,below=(k+size)&tileMask;
      pixels[k*4]=127.5+127*(field[left]-field[right]);
      pixels[k*4+1]=127.5+127*(field[above]-field[below]);
      pixels[k*4+2]=255*field[k];
      pixels[k*4+3]=255*random();
    }
    const map=new T.DataTexture(pixels,size,size);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.generateMipmaps=true;
    map.needsUpdate=true;
    owner.addEventListener('dispose',releaseSurface);
    function releaseSurface(){
      owner.removeEventListener('dispose',releaseSurface);
      surfaces.delete(owner);
      map.dispose();
      owner.needsUpdate=true;
    }
    surfaces.set(owner,{map,releaseSurface});
    return map;
  }

  function disposeSkinSurface(owner){surfaces.get(owner)?.releaseSurface()}

  // Under-jaw visibility is shared by the cut body and the graft. Keep
  // skin albedo continuous there, and attenuate incident light instead.
  const jawVisibility=`
    float jawVisibility(vec3 p){
      float x=1.-smoothstep(.014,.080,abs(p.x));
      float y=smoothstep(.567,.685,p.y)*(1.-smoothstep(.683,.716,p.y));
      float z=smoothstep(-.050,.005,p.z)*(1.-smoothstep(.052,.094,p.z));
      return 1.-.518*x*y*z;
    }
  `;

  // Use one energy-normalized, wavelength-dependent wrapped Lambert term
  // from the cheeks down to the fingertips. Leave GGX and shadows intact.
  // This is a local approximation, not a screen-space scattering pass.
  function addSkinDiffusion(T, material, coverage) {
    const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = function (shader, renderer) {
      previous.call(this, shader, renderer);
      const chunk = T.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
        `vec3 wrap=vec3(.31,.24,.20);
         vec3 kernel=max(vec3(0.),dot(geometryNormal,directLight.direction)+wrap)/((1.+wrap)*(1.+wrap));
         vec3 scatter=mix(vec3(dotNL),kernel,.59*(${coverage}));
         reflectedLight.directDiffuse+=directLight.color*scatter*BRDF_Lambert(material.diffuseColor);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',chunk);
    };
    material.customProgramCacheKey = () => key + '|hinako-surface-v17-' + coverage;
    material.userData.hinakoSkinDiffusion = {version:17,method:'Energy-normalized wrapped diffuse, bounded local approximation',strength:.59,rgbWrap:[.31,.24,.20],emissive:false,fullSubsurfaceScattering:false};
  }
  const CANONICAL_HEIGHT = 1.9013540744781494;
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const gaussian = (x, y, cx, cy, sx, sy) => Math.exp(-0.5 * (((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));

  // All positions below are in the centered, Y-up, +Z-forward Meshy rest frame.
  // The upper face, brows, eyes, fringe, ears and hairclip always retain the clear 4K map.
  function faceBlendAt(x, y, z) {
    const front = smooth(0.022, 0.071, z);
    const side = 1 - smooth(0.077, 0.103, Math.abs(x));
    const vertical = smooth(0.680, 0.705, y) * (1 - smooth(0.773, 0.788, y));
    const cheek = Math.max(gaussian(x, y, -0.047, 0.751, 0.026, 0.024), gaussian(x, y, 0.047, 0.751, 0.026, 0.024));
    const lip = gaussian(x, y, 0, 0.726, 0.028, 0.010);
    const lowerFace = gaussian(x, y, 0, 0.713, 0.064, 0.027);
    const eyeProtect = Math.max(gaussian(x, y, -0.044, 0.802, 0.033, 0.018), gaussian(x, y, 0.044, 0.802, 0.033, 0.018));
    return clamp01((0.52 * cheek + 0.66 * lip + 0.17 * lowerFace) * front * side * vertical * (1 - eyeProtect));
  }

  function noseDeltaAt(x, y, z) {
    const front = smooth(0.072, 0.105, z);
    const band = smooth(0.737, 0.750, y) * (1 - smooth(0.811, 0.823, y));
    const side = 1 - smooth(0.031, 0.045, Math.abs(x));
    const tip = 0.0026 * gaussian(x, y, 0, 0.765, 0.016, 0.014);
    const bridge = 0.0010 * gaussian(x, y, 0, 0.791, 0.011, 0.018);
    return -Math.min(0.003, tip + bridge) * front * band * side;
  }

  window.applyHinakoAppearance = function (T, options = {}) {
    const root = options.root;
    if (!root) throw new Error('Hinako appearance needs the unanimated character root.');
    if (handles.has(root)) return handles.get(root);
    const frame = options.normalizationRoot || root;
    root.updateWorldMatrix(true, true);
    frame.updateWorldMatrix(true, true);
    const frameInverse = frame.matrixWorld.clone().invert();
    const meshes = options.meshes ? Array.from(options.meshes) : [];
    if (!options.meshes) root.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) meshes.push(o); });
    const bounds = new T.Box3(), p = new T.Vector3();
    const entries = meshes.map(mesh => {
      const toFrame = frameInverse.clone().multiply(mesh.matrixWorld);
      const fromFrame = toFrame.clone().invert();
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) bounds.expandByPoint(p.fromBufferAttribute(positions, i).applyMatrix4(toFrame));
      return { mesh, toFrame, fromFrame };
    });
    const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3());
    if (!Number.isFinite(size.y) || size.y < 1e-6) throw new Error('Hinako appearance found no finite character height.');
    const canonicalScale = CANONICAL_HEIGHT / size.y;
    const report = { version: 1, frameHeight: size.y, canonicalScale, frameCenter: center.toArray(), meshes: meshes.length, tintedVertices: 0, noseVertices: 0, maxCanonicalNoseShift: 0, eyeRegionMaxBlend: 0, topologyPreserved: true, uvPreserved: true };
    const clonedMaterials = [], clonedGeometries = [];
    const toneTexture = options.toneTexture || null;
    if (toneTexture) {
      toneTexture.colorSpace = T.SRGBColorSpace;
      toneTexture.flipY = false;
      toneTexture.needsUpdate = true;
    }
    for (const { mesh, toFrame, fromFrame } of entries) {
      const oldGeometry = mesh.geometry;
      const geometry = oldGeometry.clone();
      clonedGeometries.push(geometry);
      const positions = geometry.attributes.position, normals = geometry.attributes.normal;
      const tangents = geometry.attributes.tangent;
      const blend = new Float32Array(positions.count);
      const normalToFrame = new T.Matrix3().getNormalMatrix(toFrame);
      const normalToMesh = new T.Matrix3().getNormalMatrix(fromFrame);
      const linearToFrame = new T.Matrix3().setFromMatrix4(toFrame);
      const linearToMesh = new T.Matrix3().setFromMatrix4(fromFrame);
      const n = new T.Vector3(), tangent = new T.Vector3();
      const hasMorphs = (geometry.morphAttributes.position?.length || 0) > 0;
      const softenNose = options.softenNose !== false && !oldGeometry.userData.hinakoNoseAdjusted && !hasMorphs;
      for (let i = 0; i < positions.count; i++) {
        p.fromBufferAttribute(positions, i).applyMatrix4(toFrame);
        const x = (p.x - center.x) * canonicalScale, y = (p.y - center.y) * canonicalScale, z = (p.z - center.z) * canonicalScale;
        const weight = faceBlendAt(x, y, z);
        blend[i] = weight;
        if (weight > 0.001) report.tintedVertices++;
        if (y >= 0.788 && y <= 0.830 && z > 0.060) report.eyeRegionMaxBlend = Math.max(report.eyeRegionMaxBlend, weight);
        if (!softenNose) continue;
        const dz = noseDeltaAt(x, y, z);
        if (Math.abs(dz) < 1e-8) continue;
        report.noseVertices++;
        report.maxCanonicalNoseShift = Math.max(report.maxCanonicalNoseShift, Math.abs(dz));
        p.z += dz / canonicalScale;
        p.applyMatrix4(fromFrame);
        positions.setXYZ(i, p.x, p.y, p.z);

        // Transform the existing smooth normals by the local deformation Jacobian.
        // Rebuilding normals per indexed UV island would introduce hard face seams.
        const e = 0.0001;
        const dx = (noseDeltaAt(x + e, y, z) - noseDeltaAt(x - e, y, z)) / (2 * e);
        const dy = (noseDeltaAt(x, y + e, z) - noseDeltaAt(x, y - e, z)) / (2 * e);
        const ddz = (noseDeltaAt(x, y, z + e) - noseDeltaAt(x, y, z - e)) / (2 * e);
        if (normals) {
          n.fromBufferAttribute(normals, i).applyMatrix3(normalToFrame).normalize();
          const nz = n.z / (1 + ddz);
          n.set(n.x - dx * nz, n.y - dy * nz, nz).applyMatrix3(normalToMesh).normalize();
          normals.setXYZ(i, n.x, n.y, n.z);
        }
        if (tangents) {
          tangent.fromBufferAttribute(tangents, i).applyMatrix3(linearToFrame).normalize();
          tangent.z = dx * tangent.x + dy * tangent.y + (1 + ddz) * tangent.z;
          tangent.applyMatrix3(linearToMesh).normalize();
          tangents.setXYZW(i, tangent.x, tangent.y, tangent.z, tangents.getW(i));
        }
      }
      if (softenNose) geometry.userData.hinakoNoseAdjusted = true;
      if (hasMorphs) report.noseSkippedForExistingMorphs = true;
      geometry.setAttribute('hinakoFaceBlend', new T.BufferAttribute(blend, 1));
      positions.needsUpdate = true;
      if (normals) normals.needsUpdate = true;
      if (tangents) tangents.needsUpdate = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      mesh.geometry = geometry;

      const originals = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const materials = originals.map(original => {
        const material = original.clone();
        clonedMaterials.push(material);
        if (options.originalTexture) material.map = options.originalTexture;
        if (material.map) { material.map.colorSpace = T.SRGBColorSpace; material.map.flipY = false; material.map.needsUpdate = true; }
        const toCanonical = new T.Matrix4().makeScale(canonicalScale, canonicalScale, canonicalScale)
          .multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z)).multiply(toFrame);
        material.userData.hinakoNeckTint = neckTint;
        const preceding = original.onBeforeCompile;
        const precedingKey = original.customProgramCacheKey.bind(original);
        material.onBeforeCompile = function (shader, renderer) {
          if (preceding) preceding.call(this, shader, renderer);
          if (!this.map) return;
          // Gate the shared atlas twice. Rest-space bounds reject the bag,
          // shoes and hair. The original linear chroma keeps the navy collar,
          // white shirt and red bow out of the correction, even while moving.
          shader.uniforms.hinakoBodyFrame = { value: toCanonical };
          shader.uniforms.hinakoSurface = { value: skinSurface(T, material) };
          shader.uniforms.hinakoNeckTint = { value: new T.Vector3(...neckTint) };
          shader.vertexShader = 'uniform mat4 hinakoBodyFrame; varying vec4 vHinakoSkin;\n' + jawVisibility +
            shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
              vec3 rest=(hinakoBodyFrame*vec4(position,1.)).xyz;
              float x=abs(rest.x), y=rest.y;
              float chest=(1.-smoothstep(.082,.128,x))*smoothstep(.519,.572,y)*(1.-smoothstep(.70,.74,y));
              float arms=smoothstep(.125,.17,x)*(1.-smoothstep(.416,.473,y));
              float legs=smoothstep(-.63,-.57,y)*(1.-smoothstep(.04,.11,y));
              float flush=max(arms*(1.-smoothstep(.014,.09,abs(y-.28))),legs*(1.-smoothstep(.01,.104,abs(y+.379))));
              vHinakoSkin=vec4(max(max(arms,legs),chest),flush,chest*smoothstep(.645,.674,y),jawVisibility(rest));`);
          shader.fragmentShader = 'uniform sampler2D hinakoSurface; uniform vec3 hinakoNeckTint; varying vec4 vHinakoSkin; float hinakoSkinCoverage;\n' +
            shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
              vec3 base=diffuseColor.rgb;
              hinakoSkinCoverage=vHinakoSkin.x*smoothstep(.058,.19,base.r-base.g)
                *smoothstep(.003,.041,base.g-base.b)*smoothstep(.15,.31,base.g);
              vec3 skinGain=hinakoNeckTint+vec3(.009,-.027,-.013)*vHinakoSkin.y;
              // Both atlases sample approximately 1,700 texels per metre.
              vec4 grain=texture2D(hinakoSurface,vMapUv*30.)-.5;
              skinGain+=vec3(.115,.105,.10)*grain.a;
              diffuseColor.rgb=mix(base,base*skinGain,hinakoSkinCoverage);`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
              roughnessFactor*=1.-(.27+.10*grain.b)*hinakoSkinCoverage;`)
            .replace('#include <normal_fragment_maps>', `vec3 bodyNormal=normal;
              #include <normal_fragment_maps>
              normal=mix(normal,bodyNormal,hinakoSkinCoverage*(.30+.70*vHinakoSkin.z));
              #ifdef USE_NORMALMAP_TANGENTSPACE
                normal+=tbn*vec3(.12*grain.rg*hinakoSkinCoverage,0.);
              #endif
              normal=normalize(normal);`)
            .replace('#include <opaque_fragment>', `
              outgoingLight*=mix(1.,vHinakoSkin.w,hinakoSkinCoverage);
              #include <opaque_fragment>`);
          if (!toneTexture) return;
          shader.uniforms.hinakoToneMap = { value: toneTexture };
          shader.vertexShader = 'attribute float hinakoFaceBlend;\nvarying float vHinakoFaceBlend;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvHinakoFaceBlend = hinakoFaceBlend;');
          shader.fragmentShader = 'uniform sampler2D hinakoToneMap;\nvarying float vHinakoFaceBlend;\n' + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\nvec3 hinakoTone = texture2D(hinakoToneMap, vMapUv).rgb;\ndiffuseColor.rgb = mix(diffuseColor.rgb, hinakoTone * diffuse, clamp(vHinakoFaceBlend, 0.0, 1.0));\n#endif');
        };
        material.customProgramCacheKey = () => precedingKey() + '|hinako-appearance-v17-' + (toneTexture ? 'tone' : 'clear');
        if (material.map) addSkinDiffusion(T, material, 'hinakoSkinCoverage');
        material.needsUpdate = true;
        return material;
      });
      mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
    }
    root.userData.hinakoAppearance = report;
    const result = { report, meshes, materials: clonedMaterials, geometries: clonedGeometries };
    handles.set(root, result);
    return result;
  };
  window.HinakoAppearanceMath = Object.freeze({ faceBlendAt, noseDeltaAt, addSkinDiffusion, skinSurface, disposeSkinSurface, jawVisibility, canonicalHeight: CANONICAL_HEIGHT });
})();
