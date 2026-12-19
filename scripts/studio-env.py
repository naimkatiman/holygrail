# Renders the studio lighting used for reflections and writes lib/studio-env.js.
# Build-time only. Run with Blender 5.x:
#   blender --background --factory-startup --python scripts/studio-env.py
# The scene is built here from primitives, rendered with Cycles through an
# equirectangular camera, and stored as two small PNGs per studio: an 8-bit
# colour mantissa and a shared exponent, so highlights keep their real range.
import bpy, math, os, struct, zlib, base64, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'lib', 'studio-env.js')
TMP = os.environ.get('STUDIO_TMP', os.path.join(ROOT, 'dist', 'studio'))
W, H, SAMPLES = 512, 256, 96

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
    scene.cycles.device = 'CPU'
    scene.render.resolution_x, scene.render.resolution_y = W * 2, H * 2
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_depth = '32'
    scene.view_settings.view_transform = 'Raw'
    world = bpy.data.worlds.new('world')
    world.use_nodes = True
    scene.world = world
    cam = bpy.data.cameras.new('pano')
    cam.type = 'PANO'
    try: cam.panorama_type = 'EQUIRECTANGULAR'
    except Exception: cam.cycles.panorama_type = 'EQUIRECTANGULAR'
    obj = bpy.data.objects.new('pano', cam)
    obj.location = (0, 0, 0.6)
    obj.rotation_euler = (math.radians(90), 0, 0)
    scene.collection.objects.link(obj)
    scene.camera = obj
    return scene, world

def sky(world, rgb, strength):
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*rgb, 1)
    bg.inputs[1].default_value = strength

def emitter(name, size, location, target, rgb, strength):
    bpy.ops.mesh.primitive_plane_add(size=1, location=location)
    o = bpy.context.object
    o.name = name
    o.scale = (size[0], size[1], 1)
    d = np.array(target, dtype=float) - np.array(location, dtype=float)
    d /= np.linalg.norm(d)
    o.rotation_euler = (math.acos(max(-1, min(1, -d[2]))), 0, math.atan2(d[1], d[0]) - math.pi / 2)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs[0].default_value = (*rgb, 1)
    e.inputs[1].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(e.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    return o

def floor(rgb, roughness, z=-1.2, size=60):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    o = bpy.context.object
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = roughness
    o.data.materials.append(m)

def ink():
    scene, world = reset()
    sky(world, (0.010, 0.016, 0.034), 1.0)
    floor((0.012, 0.018, 0.034), 0.32)
    emitter('key', (5.0, 3.2), (-4.2, 3.6, 5.2), (0, 0, 0.4), (1.0, 0.965, 0.92), 16.0)
    emitter('rim', (0.7, 5.5), (5.6, -2.4, 2.6), (0, 0, 0.6), (0.72, 0.84, 1.0), 22.0)
    emitter('top', (7.0, 7.0), (0, 0, 7.5), (0, 0, 0), (0.86, 0.92, 1.0), 1.6)
    emitter('kick', (3.0, 0.5), (-1.5, -6.5, 0.2), (0, 0, 0.6), (0.55, 0.72, 1.0), 5.0)
    return scene

def day():
    scene, world = reset()
    sky(world, (0.80, 0.87, 0.97), 1.15)
    floor((0.86, 0.88, 0.90), 0.75)
    emitter('sun', (4.2, 4.2), (-5.0, 3.4, 6.4), (0, 0, 0.2), (1.0, 0.96, 0.88), 26.0)
    emitter('window', (2.2, 6.0), (6.4, 1.2, 3.0), (0, 0, 0.6), (0.90, 0.95, 1.0), 6.0)
    emitter('bounce', (8.0, 2.0), (0, -7.0, 1.0), (0, 0, 0.6), (1.0, 0.98, 0.95), 1.2)
    return scene

def render(scene, name):
    os.makedirs(TMP, exist_ok=True)
    path = os.path.join(TMP, name + '.exr')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape(h, w, 4)[::-1, :, :3]                       # top row first
    rgb = rgb.reshape(H, 2, W, 2, 3).mean(axis=(1, 3))           # 2x2 box filter
    return np.clip(rgb, 0, 4096).astype(np.float64)

def png(pixels):                                                  # uint8 array, HxWxC with C in (1,3)
    h, w, c = pixels.shape
    raw = b''.join(b'\x00' + pixels[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 0 if c == 1 else 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')

def encode(rgb):
    peak = np.maximum(rgb.max(axis=2), 1e-6)
    e = np.clip(np.ceil(np.log2(peak)), -16, 15)
    mant = np.clip(np.round(rgb / (2.0 ** e)[..., None] * 255), 0, 255).astype(np.uint8)
    expo = (e + 128).astype(np.uint8)[..., None]
    uri = lambda b: 'data:image/png;base64,' + base64.b64encode(b).decode('ascii')
    return uri(png(mant)), uri(png(expo)), mant.astype(np.float64) / 255 * (2.0 ** e)[..., None]

# What the page checks the decoded light against (lib/studio-decode.js) and
# the direction of the brightest source: the luminance-weighted mean direction
# of pixels at half the peak luminance or more, in the equirectangular
# convention three.js samples with (u = atan2(z, x), v = asin(y)).
def facts(stored):
    lum = stored @ np.array([.2126, .7152, .0722])
    j, i = np.nonzero(lum >= lum.max() * .5)
    phi = ((i + .5) / W - .5) * 2 * math.pi
    th = (1 - (j + .5) / H - .5) * math.pi
    w = lum[j, i] * np.cos(th)
    d = np.array([np.sum(w * np.cos(th) * np.cos(phi)), np.sum(w * np.sin(th)), np.sum(w * np.cos(th) * np.sin(phi))])
    d /= np.linalg.norm(d)
    return float(stored.mean()), float(stored.max()), [round(float(v), 3) for v in d]

studios = {}
for name, build in (('ink', ink), ('day', day)):
    rgb = render(build(), name)
    colour, exponent, stored = encode(rgb)
    studios[name] = (colour, exponent) + facts(stored)
    print('studio', name, 'mean', round(studios[name][2], 5), 'peak', round(studios[name][3], 4), 'key', studios[name][4], 'bytes', len(colour) + len(exponent))

lines = ['// Generated by scripts/studio-env.py with Blender ' + bpy.app.version_string + '. Do not edit by hand.',
         '// Each studio is an equirectangular render stored as colour mantissa and exponent (value = colour / 255 * 2 ** (exponent - 128)).',
         'export const studioSize = [' + str(W) + ', ' + str(H) + ']',
         'export const studioFacts = {' + ', '.join(name + ': {mean: ' + str(round(m, 5)) + ', peak: ' + str(round(p, 4)) + ', key: [' + ', '.join(str(v) for v in k) + ']}' for name, (_, _, m, p, k) in studios.items()) + '}']
for name, (colour, exponent, _, _, _) in studios.items():
    lines.append('export const ' + name + "Studio = ['" + colour + "', '" + exponent + "']")
with open(OUT, 'w', newline='\n') as f:
    f.write('\n'.join(lines) + '\n')
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
