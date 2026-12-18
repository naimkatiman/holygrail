// Run with paths to unmodified, separately installed esbuild and Three.js.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'

const require = createRequire(import.meta.url)
const es = require(process.env.ESBUILD_ROOT || 'esbuild')
const mod = process.env.THREE_ROOT || dirname(dirname(require.resolve('three')))
const pkg = JSON.parse(readFileSync(resolve(mod,'package.json'),'utf8'))
if(pkg.version !== '0.187.0'||es.version !== '0.21.5') throw Error('Use three 0.187.0 and esbuild 0.21.5.')
const api='ACESFilmicToneMapping, AdditiveBlending, AgXToneMapping, AmbientLight, BackSide, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, ClampToEdgeWrapping, Clock, Color, ConeGeometry, CurvePath, CylinderGeometry, DataTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, EdgesGeometry, EquirectangularReflectionMapping, Euler, ExtrudeGeometry, Float32BufferAttribute, FloatType, Fog, FogExp2, FrontSide, Group, HalfFloatType, HemisphereLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Line, LineBasicMaterial, LineCurve3, LineDashedMaterial, LineSegments, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, MathUtils, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, NoBlending, NoToneMapping, NormalBlending, Object3D, OrthographicCamera, PCFSoftShadowMap, PMREMGenerator, PerspectiveCamera, Plane, PlaneGeometry, PointLight, Points, PointsMaterial, QuadraticBezierCurve3, Quaternion, RGBAFormat, Ray, Raycaster, RepeatWrapping, RingGeometry, SRGBColorSpace, Scene, ShaderMaterial, ShadowMaterial, Shape, Sphere, SphereGeometry, Spherical, SpotLight, Sprite, SpriteMaterial, Texture, TorusGeometry, TubeGeometry, Uint16BufferAttribute, Uint32BufferAttribute, UnsignedByteType, VSMShadowMap, Vector2, Vector3, Vector4, WebGLRenderTarget, WebGLRenderer'
// Addons ship in the same three 0.187.0 package and share the one bundled core.
const addons=[["RoundedBoxGeometry","geometries/RoundedBoxGeometry.js"],["RoomEnvironment","environments/RoomEnvironment.js"],["mergeGeometries, mergeVertices","utils/BufferGeometryUtils.js"],["EffectComposer","postprocessing/EffectComposer.js"],["RenderPass","postprocessing/RenderPass.js"],["ShaderPass","postprocessing/ShaderPass.js"],["UnrealBloomPass","postprocessing/UnrealBloomPass.js"],["OutputPass","postprocessing/OutputPass.js"],["GTAOPass","postprocessing/GTAOPass.js"],["BokehPass","postprocessing/BokehPass.js"],["SMAAPass","postprocessing/SMAAPass.js"]]
const license=readFileSync(resolve(mod,'LICENSE'),'utf8').trim().replaceAll('\r','')
const result=es.buildSync({
  stdin:{contents:"export { "+api+" } from 'three';\n"+addons.map(([names,path])=>"export { "+names+" } from 'three/examples/jsm/"+path+"';").join('\n'),resolveDir:resolve(mod,'../..')},
  write:false,bundle:true,format:'esm',platform:'browser', target:'es2022',
  minify:true,supported:{'template-literal':false},legalComments:'inline',
  banner:{js:'// @ts-nocheck\n/*! Three.js r187 · minified upstream ESM subset\n'+license+'\n*/'}
})
const js=result.outputFiles[0].text
const sha = createHash('sha256').update(js).digest('hex')
if(sha!=='4a249341ad0674d6acbe4a3978e38cea3935c4e0782e1dec18e7e3781e3c9e00') throw Error('Unexpected bundle '+sha)
writeFileSync(new URL('../lib/three.js',import.meta.url),js)
console.log('Verified Three.js subset '+sha)
