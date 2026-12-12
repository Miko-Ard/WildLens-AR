import bpy
import os
import math
import shutil
from mathutils import Vector

INPUT_DIR = r"D:\Productifity\Game\Model3Dd\model\obj"
OUTPUT_DIR = r"D:\Productifity\Game\Model3Dd\model\fbx"
TEX_DIR = os.path.join(OUTPUT_DIR, "_tex")

if os.path.exists(OUTPUT_DIR):
    shutil.rmtree(OUTPUT_DIR, ignore_errors=True)
os.makedirs(TEX_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_anim_style(name_lower: str) -> str:
    if "rafflesia" in name_lower or "bunga" in name_lower:
        return "flora"
    if "ifrit" in name_lower or "kraken" in name_lower or "dragon" in name_lower:
        return "hover"
    return "breathe"


def parse_mtl_data(obj_path: str) -> tuple[dict, dict]:
    """Read Kd (diffuse RGB) and d (alpha) for each material from the accompanying .mtl file."""
    mtl_path = os.path.splitext(obj_path)[0] + ".mtl"
    colors = {}
    alphas = {}
    if not os.path.exists(mtl_path):
        return colors, alphas
    current_mtl = None
    with open(mtl_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            parts = line.strip().split()
            if not parts:
                continue
            if parts[0] == "newmtl" and len(parts) >= 2:
                current_mtl = parts[1]
            elif parts[0] == "Kd" and len(parts) >= 4 and current_mtl:
                colors[current_mtl] = (float(parts[1]), float(parts[2]), float(parts[3]))
            elif parts[0] == "d" and len(parts) >= 2 and current_mtl:
                alphas[current_mtl] = float(parts[1])
    return colors, alphas


def apply_mtl_colors_to_materials(mesh_obj, mtl_colors: dict, mtl_alphas: dict, base_name: str):
    """Tint each material's Base Color texture with its Kd color and deduplicate identical materials for clean Unity import."""
    tex_cache = {}
    mat_cache = {}
    slot_remap = {}

    for slot_idx, slot in enumerate(mesh_obj.material_slots):
        mat = slot.material
        if not mat:
            continue
        mat.use_nodes = True
        kd = mtl_colors.get(mat.name)
        alpha = mtl_alphas.get(mat.name, 1.0)
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue

        # Remove spurious map_d links on opaque materials
        alpha_input = bsdf.inputs.get("Alpha")
        if alpha_input and alpha >= 0.99:
            for lnk in list(alpha_input.links):
                mat.node_tree.links.remove(lnk)
            alpha_input.default_value = 1.0

        if not kd:
            continue

        base_input = bsdf.inputs.get("Base Color")
        if not base_input:
            continue

        is_textured = False
        orig_img_name = ""
        if base_input.is_linked:
            src_node = base_input.links[0].from_node
            if src_node.type == "TEX_IMAGE" and src_node.image:
                is_textured = True
                orig_img_name = src_node.image.name

        m_key = (is_textured, orig_img_name, round(kd[0], 3), round(kd[1], 3), round(kd[2], 3), round(alpha, 2))
        if m_key in mat_cache:
            slot_remap[slot_idx] = mat_cache[m_key]
            continue

        mat_cache[m_key] = slot_idx

        if is_textured:
            src_node = base_input.links[0].from_node
            orig_img = src_node.image
            key = (orig_img.name, round(kd[0], 3), round(kd[1], 3), round(kd[2], 3))
            if key in tex_cache:
                src_node.image = tex_cache[key]
            else:
                new_img = orig_img.copy()
                r_int = int(max(0, min(255, round(kd[0] * 255))))
                g_int = int(max(0, min(255, round(kd[1] * 255))))
                b_int = int(max(0, min(255, round(kd[2] * 255))))
                tex_name = f"{base_name}_{r_int}_{g_int}_{b_int}"
                new_img.name = tex_name
                pixels = list(new_img.pixels[:])
                r_mul, g_mul, b_mul = kd
                for i in range(0, len(pixels), 4):
                    pixels[i] *= r_mul
                    pixels[i + 1] *= g_mul
                    pixels[i + 2] *= b_mul
                new_img.pixels[:] = pixels
                tex_path = os.path.join(TEX_DIR, f"{tex_name}.png")
                new_img.filepath_raw = tex_path
                new_img.file_format = "PNG"
                new_img.save()
                tex_cache[key] = new_img
                src_node.image = new_img
        else:
            # Non-textured material (typically Roblox Neon) -> set Base Color + subtle Emission
            base_input.default_value = (kd[0], kd[1], kd[2], 1.0)
            em_col = bsdf.inputs.get("Emission Color")
            em_str = bsdf.inputs.get("Emission Strength")
            if em_col and em_str:
                em_col.default_value = (kd[0], kd[1], kd[2], 1.0)
                em_str.default_value = 1.8

    # Remap polygons to canonical material slots & purge unused slots
    if slot_remap:
        for poly in mesh_obj.data.polygons:
            if poly.material_index in slot_remap:
                poly.material_index = slot_remap[poly.material_index]
        bpy.context.view_layer.objects.active = mesh_obj
        bpy.ops.object.material_slot_remove_unused()


def process_obj(obj_path: str):
    base_name = os.path.splitext(os.path.basename(obj_path))[0]
    fbx_path = os.path.join(OUTPUT_DIR, f"{base_name}.fbx")
    style = get_anim_style(base_name.lower())
    mtl_colors, mtl_alphas = parse_mtl_data(obj_path)

    clear_scene()

    bpy.ops.wm.obj_import(filepath=obj_path)

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        print(f"[SKIP] No mesh found in {obj_path}")
        return

    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()

    mesh_obj = bpy.context.view_layer.objects.active
    mesh_obj.name = f"{base_name}_Mesh"

    apply_mtl_colors_to_materials(mesh_obj, mtl_colors, mtl_alphas, base_name)

    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    bbox = [mesh_obj.matrix_world @ Vector(corner) for corner in mesh_obj.bound_box]
    min_x = min(v.x for v in bbox)
    max_x = max(v.x for v in bbox)
    min_y = min(v.y for v in bbox)
    max_y = max(v.y for v in bbox)
    min_z = min(v.z for v in bbox)
    max_z = max(v.z for v in bbox)

    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    height = max(0.1, max_z - min_z)

    mesh_obj.location = Vector((-cx, -cy, -min_z))
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    arm_data = bpy.data.armatures.new(f"{base_name}_Armature")
    arm_obj = bpy.data.objects.new(base_name, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.object.mode_set(mode="EDIT")
    root_bone = arm_data.edit_bones.new("Root")
    root_bone.head = Vector((0.0, 0.0, 0.0))
    root_bone.tail = Vector((0.0, 0.0, height * 0.25))

    body_bone = arm_data.edit_bones.new("Body")
    body_bone.head = Vector((0.0, 0.0, height * 0.25))
    body_bone.tail = Vector((0.0, 0.0, height * 0.75))
    body_bone.parent = root_bone
    bpy.ops.object.mode_set(mode="OBJECT")

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    vg = mesh_obj.vertex_groups.new(name="Body")
    all_verts = [v.index for v in mesh_obj.data.vertices]
    vg.add(all_verts, 1.0, "REPLACE")

    bpy.context.scene.render.fps = 30
    bpy.context.scene.frame_start = 0
    bpy.context.scene.frame_end = 90

    action = bpy.data.actions.new(name="Idle")
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = action

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pbone = arm_obj.pose.bones["Body"]
    pbone.rotation_mode = "XYZ"

    for frame in range(0, 91, 5):
        t = (frame / 90.0) * math.pi * 2.0
        s = math.sin(t)
        c = math.cos(t)

        if style == "flora":
            pbone.location = Vector((0.0, 0.0, s * height * 0.02))
            pbone.rotation_euler = (math.radians(s * 2.5), math.radians(c * 2.5), 0.0)
            pbone.scale = Vector((1.0 + s * 0.035, 1.0 + s * 0.035, 1.0 + s * 0.05))
        elif style == "hover":
            pbone.location = Vector((0.0, 0.0, (s * 0.5 + 0.5) * height * 0.08))
            pbone.rotation_euler = (math.radians(s * 3.5), math.radians(c * 3.0), math.radians(s * 2.0))
            pbone.scale = Vector((1.0, 1.0, 1.0))
        else:
            pbone.location = Vector((0.0, 0.0, s * height * 0.015))
            pbone.rotation_euler = (math.radians(s * 2.0), math.radians(c * 1.8), 0.0)
            pbone.scale = Vector((1.0 + s * 0.015, 1.0 + s * 0.015, 1.0 + s * 0.03))

        pbone.keyframe_insert(data_path="location", frame=frame)
        pbone.keyframe_insert(data_path="rotation_euler", frame=frame)
        pbone.keyframe_insert(data_path="scale", frame=frame)

    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.export_scene.fbx(
        filepath=fbx_path,
        use_selection=False,
        apply_scale_options="FBX_SCALE_ALL",
        object_types={"ARMATURE", "MESH"},
        bake_anim=True,
        bake_anim_use_all_actions=False,
        bake_anim_use_nla_strips=False,
        bake_anim_step=1.0,
        bake_anim_simplify_factor=0.5,
        add_leaf_bones=False,
        path_mode="COPY",
        embed_textures=True,
    )
    print(f"[OK] Exported {fbx_path} (style={style}, verts={len(all_verts)}, mats={len(mesh_obj.material_slots)})")


obj_files = sorted(
    os.path.join(INPUT_DIR, f)
    for f in os.listdir(INPUT_DIR)
    if f.lower().endswith(".obj")
)

print(f"Found {len(obj_files)} OBJ files in {INPUT_DIR}")
for path in obj_files:
    process_obj(path)
print("Done!")
