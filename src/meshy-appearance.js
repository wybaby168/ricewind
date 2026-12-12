/* Reference-guided finishing of the Meshy character. No topology, UV or rig changes. */
(function () {
  'use strict';
  const handles = new WeakMap();
  // Match the cooler body atlas to the separate head. The graft reuses the
  // very same linear multiplier at its seam, before blending into facial skin.
  const neckTint = [1.19, .95, .925];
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
          // Use the unskinned rest position so the colour stays on the neck
          // when the rider turns or leans. Fade out before the shoulders.
          shader.uniforms.hinakoBodyFrame = { value: toCanonical };
          shader.uniforms.hinakoNeckTint = { value: new T.Vector3(...neckTint) };
          shader.vertexShader = 'uniform mat4 hinakoBodyFrame;\nvarying float vHinakoThroat;\n' +
            shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
              vec3 throat=(hinakoBodyFrame*vec4(position,1.0)).xyz;
              vHinakoThroat=smoothstep(.485,.645,throat.y)*(1.0-smoothstep(.70,.74,throat.y))
                *(1.0-smoothstep(.065,.115,abs(throat.x)));`);
          shader.fragmentShader = 'uniform vec3 hinakoNeckTint;\nvarying float vHinakoThroat;\n' +
            shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
              diffuseColor.rgb*=mix(vec3(1.0),hinakoNeckTint,vHinakoThroat);`);
          if (!toneTexture) return;
          shader.uniforms.hinakoToneMap = { value: toneTexture };
          shader.vertexShader = 'attribute float hinakoFaceBlend;\nvarying float vHinakoFaceBlend;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvHinakoFaceBlend = hinakoFaceBlend;');
          shader.fragmentShader = 'uniform sampler2D hinakoToneMap;\nvarying float vHinakoFaceBlend;\n' + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\nvec3 hinakoTone = texture2D(hinakoToneMap, vMapUv).rgb;\ndiffuseColor.rgb = mix(diffuseColor.rgb, hinakoTone * diffuse, clamp(vHinakoFaceBlend, 0.0, 1.0));\n#endif');
        };
        material.customProgramCacheKey = () => precedingKey() + '|hinako-appearance-v12-' + (toneTexture ? 'tone' : 'clear');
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
  window.HinakoAppearanceMath = Object.freeze({ faceBlendAt, noseDeltaAt, canonicalHeight: CANONICAL_HEIGHT });
})();
