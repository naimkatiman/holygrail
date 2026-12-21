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
const api='CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace, AmbientLight, BoxGeometry, BufferGeometry, CircleGeometry, Color, CurvePath, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute, Group, HemisphereLight, InstancedMesh, Line, LineBasicMaterial, LineCurve3, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, Quaternion, Raycaster, RingGeometry, Scene, SphereGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer'
const license=readFileSync(resolve(mod,'LICENSE'),'utf8').trim().replaceAll('\r','')
const result=es.buildSync({
  stdin:{contents:"export { "+api+" } from 'three';",resolveDir:resolve(mod,'../..')},
  write:false,bundle:true,format:'esm',platform:'browser', target:'es2022',
  minify:true,supported:{'template-literal':false},legalComments:'inline',
  banner:{js:'// @ts-nocheck\n/*! Three.js r187 · minified upstream ESM subset\n'+license+'\n*/'}
})
const js=result.outputFiles[0].text
const sha = createHash('sha256').update(js).digest('hex')
if(sha!=='980f1e5969997193a4eaffef43d3f722d61b4dd259ede355863425cf29a9db23') throw Error('Unexpected bundle '+sha)
writeFileSync(new URL('../lib/three.js',import.meta.url),js)
console.log('Verified Three.js subset '+sha)
