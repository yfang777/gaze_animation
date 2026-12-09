"""Convert the coursework portrait to a textured, self-contained glTF binary."""
import argparse
import io
import json
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ARRAY_TYPES = {"f": 5126, "H": 5123, "B": 5121, "I": 5125}
SHAPES = {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4", 16: "MAT4"}


class BinaryGLTF:
    def __init__(self):
        self.data = bytearray()
        self.doc = {key: [] for key in (
            "accessors", "bufferViews", "images", "textures", "materials", "nodes"
        )}
        self.doc["asset"] = {"version": "2.0", "generator": "gaze_animation"}

    def view(self, blob):
        self.data.extend(b"\0" * (-len(self.data) % 4))
        views = self.doc["bufferViews"]
        views.append({"buffer": 0, "byteOffset": len(self.data), "byteLength": len(blob)})
        self.data.extend(blob)
        return len(views) - 1

    def array(self, rows, dtype, bounds=False, normalized=False):
        rows = np.asarray(rows, dtype=dtype).reshape(len(rows), -1)
        entry = {"bufferView": self.view(rows.tobytes()), "componentType": ARRAY_TYPES[dtype],
                 "count": len(rows), "type": SHAPES[rows.shape[1]]}
        if bounds:
            entry.update(min=rows.min(axis=0).tolist(), max=rows.max(axis=0).tolist())
        if normalized:
            entry["normalized"] = True
        self.doc["accessors"].append(entry)
        return len(self.doc["accessors"]) - 1

    def save(self, path):
        self.doc["buffers"] = [{"byteLength": len(self.data)}]
        header = json.dumps(self.doc, separators=(",", ":")).encode()
        header += b" " * (-len(header) % 4)
        self.data.extend(b"\0" * (-len(self.data) % 4))
        with path.open("wb") as out:
            out.write(struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(self.data)))
            out.write(struct.pack("<I4s", len(header), b"JSON") + header)
            out.write(struct.pack("<I4s", len(self.data), b"BIN\0"))
            out.write(self.data)


def portrait(source, work, output):
    model_dir = work / "RK-900_by_XXMAUROXX"
    subprocess.run(["7z", "x", "-y", "-o" + str(work), "--",
                    str(source / "rk_900_by_xxmauroxx_de30rpl.7z")], check=True,
                   stdout=subprocess.DEVNULL)
    app = source / "final_projects/06_conner"
    pa7 = source / "PA7"
    binary = work / "read_portrait"
    subprocess.run(["c++", "-O2", "-std=c++17", "-I/usr/include/eigen3", "-I", str(app),
                    "-I", str(pa7 / "include"), HERE / "read_portrait.cpp",
                    *[app / (s + ".cpp") for s in ("gaze", "model", "motion")],
                    *[pa7 / "src" / (s + ".cpp") for s in ("catmull_rom_interpolation",
                      "euler_angles_to_transform", "forward_kinematics", "linear_blend_skinning")],
                    "-o", binary], check=True)
    subprocess.run([binary, model_dir / "xps.xps", work], check=True)
    glb = BinaryGLTF()
    doc = glb.doc
    roots, pivots, inverse_bind = [], [], []
    for i, row in enumerate((work / "rig.tsv").read_text().splitlines()):
        name, parent, pivot, rotation = row.split("\t")
        parent = int(parent)
        pivot = np.fromstring(pivot, sep=" ")
        pivots.append(pivot)
        local = pivot - pivots[parent] if parent >= 0 else pivot
        node = {"name": name, "translation": local.tolist(),
                "rotation": np.fromstring(rotation, sep=" ").tolist()}
        doc["nodes"].append(node)
        if parent >= 0:
            doc["nodes"][parent].setdefault("children", []).append(i)
        else:
            roots.append(i)
        matrix = np.eye(4)
        matrix[:3, 3] = -pivot
        inverse_bind.append(matrix.T.flatten())  # glTF matrices are column-major.
    doc["skins"] = [{"joints": list(range(len(pivots))), "inverseBindMatrices": glb.array(inverse_bind, "f")}]

    vertices = np.fromfile(work / "vertices.bin", "<f4").reshape(-1, 12)
    weights = np.fromfile(work / "weights.bin", "<f4").reshape(-1, 4)
    joints = np.fromfile(work / "joints.bin", "<u2").reshape(-1, 4)
    texture_ids = {}

    def texture(name, alpha=False):
        if name in texture_ids:
            return texture_ids[name]
        image = Image.open(model_dir / name).convert("RGBA" if alpha else "RGB")
        image.thumbnail((1024, 1024), Image.Resampling.LANCZOS if hasattr(Image, "Resampling") else Image.LANCZOS)
        stream = io.BytesIO()
        image.save(stream, "PNG" if alpha else "JPEG", quality=89, optimize=True)
        index = len(doc["images"])
        doc["images"].append({"bufferView": glb.view(stream.getvalue()), "name": name,
                              "mimeType": "image/png" if alpha else "image/jpeg"})
        doc["textures"].append({"source": index})
        texture_ids[name] = index
        return index

    primitives = []
    for row in (work / "surfaces.tsv").read_text().splitlines():
        index_file, name, diffuse, *maps = row.split("\t")
        triangles = np.fromfile(work / index_file, "<u4")
        used, local_indices = np.unique(triangles, return_inverse=True)
        v = vertices[used]
        # Compact per-surface buffers keep skinned draws and bounds local.
        attrs = {"POSITION": glb.array(v[:, :3], "f", bounds=True),
                 "NORMAL": glb.array(v[:, 3:6], "f"), "TEXCOORD_0": glb.array(v[:, 6:8], "f"),
                 "JOINTS_0": glb.array(joints[used], "H"), "WEIGHTS_0": glb.array(weights[used], "f")}
        alpha = diffuse in {"hairCutout2.png", "brow.png", "lash.png", "band_d.png", "badge_n.png"}
        pbr = {"metallicFactor": 0, "roughnessFactor": .36 if diffuse == "eye.png" else .76}
        mat = {"name": diffuse, "pbrMetallicRoughness": pbr, "doubleSided": True}
        if diffuse == "O_missing.png":
            pbr["baseColorFactor"] = [.01, .56, .82, 1]
            mat["emissiveFactor"] = [.01, .34, .58]
        else:
            pbr["baseColorTexture"] = {"index": texture(diffuse, alpha)}
        if alpha:
            mat.update(alphaMode="MASK", alphaCutoff=.34)
        if name.startswith("24_") and len(maps) >= 2 and diffuse != "badge_n.png":
            mat["normalTexture"] = {"index": texture(maps[1]), "scale": .40}
        # XPS triangles wind clockwise when viewed along their outward normal.
        local_indices = local_indices.reshape(-1, 3)[:, [0, 2, 1]].ravel()
        indices = glb.array(local_indices, "H" if len(used) < 65536 else "I")
        primitives.append({"attributes": attrs, "indices": indices, "material": len(doc["materials"])})
        doc["materials"].append(mat)
    doc["meshes"] = [{"name": "RK-900", "primitives": primitives}]
    roots.append(len(doc["nodes"]))
    doc["nodes"].append({"name": "Portrait", "mesh": 0, "skin": 0})
    doc["scenes"] = [{"nodes": roots}]
    doc["scene"] = 0
    glb.save(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("course_graphics", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as staging:
        portrait(args.course_graphics.resolve(), Path(staging), HERE.parent / "assets/rk900.glb")
