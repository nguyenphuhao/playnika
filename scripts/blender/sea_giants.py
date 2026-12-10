# Cá lạ siêu to cho trò "Cá lớn cá bé" (cá dữ bé phải né), dựng hoàn toàn bằng script (Blender 4.x/5.x, chạy không giao diện).
# Bốn loại (tham số đầu): shark (cá mập), hammer (cá mập búa), orca (cá voi sát thủ), whale (cá voi xanh).
# Cùng kiểu hoạt hình với scripts/blender/fish.py: khối tròn bo mềm, mắt to có chấm sáng, màu tươi.
# Toạ độ Blender: đầu ở -Y, lưng ở +Z, bên trái ở +X. Dài khoảng 2 đơn vị (game tự co lại). Cùng hướng với cá trong fish.py
# nên code trò quay mô hình như cá thường.
# Khung xương: Body, Face, Tail1, Tail2, PecL, PecR. Hoạt cảnh "Swim" lặp: cá mập vẫy đuôi sang hai bên,
# cá voi và cá voi sát thủ quẫy đuôi lên xuống (đuôi nằm ngang).
# Cách tạo lại public/assets/sea/<loại>.glb:
#   python scripts/blender/sea_giants.py shark /tmp/shark.glb      (cần gói Python bpy: pip install bpy)
#   npx @gltf-transform/cli weld /tmp/shark.glb public/assets/sea/shark.glb
#   rồi cập nhật cỡ file trong src/games/fish/fishAssets.ts (SIZES).
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix, Quaternion

out = sys.argv[-1]
KIND = sys.argv[-2]
assert KIND in ('shark', 'hammer', 'orca', 'whale'), KIND


def rgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# body: bán kính thân (ngang, dọc, cao); belly: mặt phẳng z chia lưng / bụng; head: độ phình đầu (0 nhọn, 1 tròn);
# tail_k: thân thót lại về phía đuôi; swim: 'side' (vẫy ngang) hoặc 'up' (quẫy lên xuống).
KINDS = {
    'shark': dict(top='#6d8fb3', belly_c='#f4f7fb', fin='#5d7fa3', body=(0.27, 1.0, 0.3), belly=-0.04, head=0.35, tail_k=0.78,
                  swim='side', dorsal=(0.42, 0.62, 0.0), teeth=True, brows=True, hammer=False, patch=False, grooves=False),
    'hammer': dict(top='#8a97a6', belly_c='#f2f2ee', fin='#77879a', body=(0.25, 1.0, 0.28), belly=-0.04, head=0.3, tail_k=0.8,
                   swim='side', dorsal=(0.44, 0.66, 0.0), teeth=True, brows=False, hammer=True, patch=False, grooves=False),
    'orca': dict(top='#1d2330', belly_c='#ffffff', fin='#1d2330', body=(0.3, 1.0, 0.32), belly=-0.1, head=0.85, tail_k=0.72,
                 swim='up', dorsal=(0.55, 0.32, 0.0), teeth=False, brows=False, hammer=False, patch=True, grooves=False),
    'whale': dict(top='#4b7fc4', belly_c='#d6e8f5', fin='#3f70b0', body=(0.34, 1.0, 0.34), belly=-0.12, head=1.0, tail_k=0.68,
                  swim='up', dorsal=(0.16, 0.3, 0.35), teeth=False, brows=False, hammer=False, patch=False, grooves=True),
}
K = KINDS[KIND]
bpy.ops.wm.read_factory_settings(use_empty=True)


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mat(name, color, rough=0.4, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = 1.0
    return m


M = {
    'top': mat('Top', rgb(K['top']), 0.38),
    'belly': mat('Belly', rgb(K['belly_c']), 0.4),
    'fin': mat('Fin', rgb(K['fin']), 0.4),
    'groove': mat('Groove', rgb('#8fb4d8'), 0.45),
    'eye': mat('EyeWhite', (1.0, 1.0, 1.0), 0.2),
    'pupil': mat('Pupil', (0.01, 0.01, 0.015), 0.08),
    'shine': mat('Shine', (1, 1, 1), 0.1, emit=(1, 1, 1)),
    'mouth': mat('Mouth', rgb('#5a1424'), 0.6),
    'tooth': mat('Tooth', (1, 1, 1), 0.25),
    'brow': mat('Brow', rgb('#1b2433'), 0.5),
    'cheek': mat('Cheek', rgb('#ff8fa3'), 0.5),
}
ORDER = list(M.keys())

bm = bmesh.new()
layer_part = bm.faces.layers.int.new('part')
# part: 1 thân, 2 đuôi, 3 vây khác, 4 mắt và đồ trên mặt, 10/11 vây ngực trái/phải


def add_ellipsoid(center, radii, seg=22, rings=12, rot=None, shape=None, part=1, matname='top'):
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=seg, v_segments=rings, radius=1.0)
    for v in tmp.verts:
        a, b, c = v.co
        x, y, z = a, c, b  # cực của hình cầu nằm trên trục Y
        if shape:
            x, y, z = shape(x, y, z)
        p = Vector((x * radii[0], y * radii[1], z * radii[2]))
        if rot:
            p = rot @ p
        v.co = p + Vector(center)
    me = bpy.data.meshes.new('tmp')
    tmp.to_mesh(me)
    tmp.free()
    n0 = len(bm.faces)
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bm.faces.ensure_lookup_table()
    new = list(bm.faces[n0:])
    for f in new:
        f[layer_part] = part
        f.material_index = ORDER.index(matname)
    return new


def add_cone(base, tip, r, part=4, matname='tooth'):
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, segments=8, radius1=r, radius2=0.0, depth=1.0)
    d = Vector(tip) - Vector(base)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()
    for v in tmp.verts:
        p = Vector((v.co.x, v.co.y, (v.co.z + 0.5) * d.length))
        v.co = rot @ p + Vector(base)
    me = bpy.data.meshes.new('tmp')
    tmp.to_mesh(me)
    tmp.free()
    n0 = len(bm.faces)
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bm.faces.ensure_lookup_table()
    for f in bm.faces[n0:]:
        f[layer_part] = part
        f.material_index = ORDER.index(matname)


# ---------- Thân ----------
RX, RY, RZ = K['body']


def body_k(y):
    """Hệ số thu nhỏ mặt cắt tại toạ độ y đơn vị (-1 mũi … 1 đuôi)."""
    t = (y + 1) / 2
    k = 1 - K['tail_k'] * smooth(0.25, 1.0, t)
    # Mũi: cá mập nhọn hơn, cá voi đầu tròn to.
    k *= 1 - (1 - K['head']) * 0.35 * (1 - smooth(0.0, 0.3, t))
    return k


def body_shape(x, y, z):
    k = body_k(y)
    # Cá mập: mũi hơi chúc xuống; cá voi: hàm dưới phẳng hơn.
    dz = -0.08 * (1 - smooth(-1, -0.4, y)) if K['head'] < 0.5 else 0.0
    return x * k, y, z * k + dz


def half_width(y):
    """Nửa bề ngang thân tại toạ độ y thật (để đặt răng, miệng)."""
    u = max(-1.0, min(1.0, y / RY))
    return RX * math.sqrt(max(0.0, 1 - u * u)) * body_k(u)


add_ellipsoid((0, 0, 0), K['body'], seg=40, rings=26, shape=body_shape, part=1)

# Bụng màu sáng: cắt thân bằng mặt phẳng ngang cho mép thẳng. Cá voi: thêm rãnh bụng (đường dọc thân ở nửa trước).
cuts = [K['belly']]
GROOVES = [-0.19, -0.25, -0.3] if K['grooves'] else []
for g in GROOVES:
    cuts += [g - 0.012, g + 0.012]
for zc in cuts:
    faces = [f for f in bm.faces if f[layer_part] == 1]
    geom = list({e for f in faces for e in f.edges}) + faces + list({v for f in faces for v in f.verts})
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, zc), plane_no=(0, 0, 1))
for f in bm.faces:
    if f[layer_part] != 1:
        continue
    c = f.calc_center_median()
    m = 'top'
    if c.z < K['belly']:
        m = 'belly'
        if any(abs(c.z - g) < 0.012 for g in GROOVES) and c.y < 0.15:
            m = 'groove'
    f.material_index = ORDER.index(m)


# ---------- Vây ----------
def sail(sweep, taper=0.75):
    """Vây hình tam giác bo tròn, vuốt về phía sau: z đơn vị từ -1 (gốc) tới 1 (ngọn)."""
    def f(x, y, z):
        h = (z + 1) / 2
        k = 1 - taper * h
        return x * (1 - 0.5 * h), y * k + sweep * h, z
    return f


# Vây lưng
dh, dsweep, dy = K['dorsal']
add_ellipsoid((0, dy - 0.05, RZ * body_k(dy) * 0.75 + dh * 0.5), (0.04, 0.26, dh * 0.6), shape=sail(dsweep), part=3, matname='fin')

# Đuôi
TAIL_Y = RY * 0.98
if K['swim'] == 'side':
    # Đuôi cá mập dựng đứng: thuỳ trên dài, thuỳ dưới ngắn.
    for up, length, ang in ((1, 0.4, 0.8), (-1, 0.24, 0.75)):
        rot = Matrix.Rotation(up * ang, 3, 'X')
        c = Vector((0, TAIL_Y, 0)) + rot @ Vector((0, length * 0.75, 0))
        add_ellipsoid(c, (0.035, length, 0.1), rot=rot, shape=sail(0.0, 0.6), part=2, matname='fin')
else:
    # Đuôi cá voi nằm ngang: hai thuỳ xoè sang hai bên.
    for sx in (1, -1):
        rot = Matrix.Rotation(-1.05 * sx, 3, 'Z')
        c = Vector((0.0, TAIL_Y - 0.02, 0)) + rot @ Vector((0, 0.2, 0))
        add_ellipsoid(c, (0.1, 0.24, 0.03), rot=rot, part=2, matname='fin')

# Vây ngực hai bên (vẫy khi bơi)
PEC = {}
for sx, side in ((1, 'L'), (-1, 'R')):
    py = -0.25 if K['swim'] == 'side' else -0.35
    base = Vector((half_width(py) * 0.8 * sx, py, -RZ * 0.45))
    long = 0.42 if KIND == 'whale' else 0.3
    rot = Matrix.Rotation(0.5 * sx, 3, 'Y') @ Matrix.Rotation(-0.7, 3, 'X') @ Matrix.Rotation(0.35 * sx, 3, 'Z')
    c = base + rot @ Vector((0, long * 0.8, 0))
    add_ellipsoid(c, (0.03, long, 0.1), rot=rot, part=10 if side == 'L' else 11, matname='fin')
    PEC[side] = base

# ---------- Đầu ----------
EYE_Y = -0.62 if K['head'] < 0.5 else -0.55
EYE_Z = 0.08 if K['head'] < 0.5 else 0.02
eyes = []
if K['hammer']:
    # Đầu búa: thanh ngang dẹt ở mũi, mắt ở hai đầu.
    hy = -0.82
    add_ellipsoid((0, hy, 0.03), (0.46, 0.2, 0.1), seg=36, rings=14, part=1, matname='top')
    for sx in (1, -1):
        eyes.append((Vector((0.44 * sx, hy - 0.04, 0.07)), Vector((0.85 * sx, -0.45, 0.25)), 0.11))
else:
    for sx in (1, -1):
        w = half_width(EYE_Y)
        eyes.append((Vector((w * 0.86 * sx, EYE_Y, EYE_Z)), Vector((0.8 * sx, -0.55, 0.15)), 0.12 if K['head'] < 0.5 else 0.1))

if K['patch']:
    # Mảng trắng sau mắt của cá voi sát thủ.
    for sx in (1, -1):
        y = EYE_Y + 0.17
        w = half_width(y)
        rot = Matrix.Rotation(0.25 * sx, 3, 'Z') @ Matrix.Rotation(-0.2, 3, 'X')
        add_ellipsoid((w * 0.7 * sx, y, EYE_Z + 0.1), (0.1, 0.2, 0.08), rot=rot, part=4, matname='belly')

for ec, look, r in eyes:
    look = look.normalized()
    add_ellipsoid(ec, (r, r, r), seg=24, rings=12, part=4, matname='eye')
    pc = ec + look * r * 0.55
    add_ellipsoid(pc, (r * 0.62, r * 0.62, r * 0.62), seg=20, rings=12, part=4, matname='pupil')
    hc = pc + look * r * 0.45 + Vector((0, -0.01, r * 0.3))
    add_ellipsoid(hc, (r * 0.2, r * 0.2, r * 0.2), seg=12, rings=6, part=4, matname='shine')
    if K['brows']:
        # Lông mày nghiêng: trông tinh nghịch, hơi "dữ".
        sx = 1 if ec.x > 0 else -1
        rot = Matrix.Rotation(-0.35, 3, 'X') @ Matrix.Rotation(0.2 * sx, 3, 'Y')
        add_ellipsoid(ec + Vector((0.03 * sx, 0.0, r * 1.05)), (0.03, r * 1.1, 0.025), rot=rot, part=4, matname='brow')
    if not K['hammer']:
        # Má hồng dưới mắt.
        sx = 1 if ec.x > 0 else -1
        y = ec.y + 0.13
        add_ellipsoid((half_width(y) * 0.98 * sx, y, ec.z - 0.12), (0.03, 0.07, 0.04), part=4, matname='cheek')

# Miệng: dải tối cắt ngang mũi (phần ló ra khỏi thân thành đường miệng cười), cá mập có răng trắng.
MOUTH_Z = -0.12 if K['head'] < 0.5 else -0.1
my0, my1 = (-0.9, -0.5) if K['head'] < 0.5 else (-0.98, -0.4)
mc = (my0 + my1) / 2
mlen = (my1 - my0) / 2
MOUTH_N = 18
for i in range(MOUTH_N + 1):
    # Đường miệng cong lên ở khoé (miệng cười): ghép từ các khối nhỏ chồng lên nhau theo đường cong.
    t = i / MOUTH_N
    y = my0 + (my1 - my0) * t
    z = MOUTH_Z + 0.06 * t * t + (-0.03 if K['hammer'] else 0)
    w = half_width(y) if not K['hammer'] or y > -0.75 else 0.12
    add_ellipsoid((0, y, z), (w + 0.02, mlen / MOUTH_N * 3, 0.035 if K['teeth'] else 0.024), seg=16, rings=8, part=4, matname='mouth')
if K['teeth']:
    for sx in (1, -1):
        for i in range(5):
            t = (i + 0.5) / 6
            y = my0 + (my1 - my0) * t * 0.8 + 0.02
            z = MOUTH_Z + 0.06 * t * t
            w = half_width(y) * 0.94 + 0.035
            add_cone((w * sx, y, z + 0.03), (w * sx, y, z - 0.03), 0.022)

# ---------- Lưới ----------
me = bpy.data.meshes.new(KIND)
bm.normal_update()
bm.to_mesh(me)
for m in M.values():
    me.materials.append(m)
for p in me.polygons:
    p.use_smooth = True
obj = bpy.data.objects.new(KIND, me)
bpy.context.scene.collection.objects.link(obj)

part_of = {}
pl = me.attributes['part'].data
for p in me.polygons:
    for vi in p.vertices:
        part_of[vi] = pl[p.index].value

# ---------- Khung xương ----------
arm_data = bpy.data.armatures.new('Rig')
arm = bpy.data.objects.new('Rig', arm_data)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones


def bone(name, head, tail, parent=None):
    b = eb.new(name)
    b.head, b.tail, b.roll = Vector(head), Vector(tail), 0.0
    if parent:
        b.parent = eb[parent]


bone('Body', (0, -0.1, 0), (0, 0.3, 0))
bone('Face', (0, -0.1, 0), (0, -0.6, 0), 'Body')
bone('Tail1', (0, 0.3, 0), (0, 0.7, 0), 'Body')
bone('Tail2', (0, 0.7, 0), (0, 1.4, 0), 'Tail1')
for side, base in PEC.items():
    sx = 1 if side == 'L' else -1
    bone('Pec' + side, base, base + Vector((0.12 * sx, 0.1, 0)), 'Body')
bpy.ops.object.mode_set(mode='OBJECT')

groups = {n: obj.vertex_groups.new(name=n) for n in ['Body', 'Face', 'Tail1', 'Tail2', 'PecL', 'PecR']}


def spine_weights(y):
    f = 1 - smooth(-0.35, -0.05, y)
    t1 = smooth(0.2, 0.45, y)
    t2 = smooth(0.6, 0.85, y)
    return {'Face': f, 'Body': (1 - f) * (1 - t1), 'Tail1': t1 * (1 - t2), 'Tail2': t2}


for v in me.vertices:
    part = part_of.get(v.index, 1)
    if part == 4:
        w = {'Face': 1.0}
    elif part == 10:
        w = {'PecL': 1.0}
    elif part == 11:
        w = {'PecR': 1.0}
    else:
        w = spine_weights(v.co.y)
    for n, val in w.items():
        if val > 1e-4:
            groups[n].add([v.index], val, 'REPLACE')

me.attributes.remove(me.attributes['part'])
obj.parent = arm
mod = obj.modifiers.new('Rig', 'ARMATURE')
mod.object = arm

# ---------- Hoạt cảnh bơi ----------
FR = 40
act = bpy.data.actions.new('Swim')
arm.animation_data_create()
arm.animation_data.action = act
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
# Bone dọc thân: trục Z cục bộ ≈ hướng lên (quay quanh nó là vẫy ngang), trục X cục bộ ≈ sang ngang (quay quanh nó là quẫy lên xuống).
axis = (0, 0, 1) if K['swim'] == 'side' else (1, 0, 0)
amp = {'Body': 0.05, 'Face': -0.04, 'Tail1': 0.16, 'Tail2': 0.3}
lag = {'Body': 0.0, 'Face': 0.0, 'Tail1': 0.9, 'Tail2': 1.8}
for fr in range(0, FR + 1, 2):
    ph = fr / FR * 2 * math.pi
    for n, a in amp.items():
        pb = arm.pose.bones[n]
        pb.rotation_quaternion = Quaternion(axis, a * math.sin(ph - lag[n]))
        pb.keyframe_insert('rotation_quaternion', frame=fr)
    for side, sgn in (('L', 1), ('R', -1)):
        pb = arm.pose.bones['Pec' + side]
        pb.rotation_quaternion = Quaternion((0, 1, 0), 0.3 * math.sin(ph) * sgn)
        pb.keyframe_insert('rotation_quaternion', frame=fr)
bpy.context.scene.frame_start, bpy.context.scene.frame_end = 0, FR
bpy.context.scene.render.fps = 24

print('verts', len(me.vertices), 'faces', len(me.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_skins=True,
                          export_apply=False, export_yup=True)
print('saved', out)
