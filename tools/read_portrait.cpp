// Reuse the coursework importer, relaxed pose, and corrected eyelid pivots.
#include "gaze.h"
#include "euler_angles_to_transform.h"
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
namespace fs = std::filesystem;

int main(int argc, char **argv) try {
    if (argc != 3) return 2;
    const fs::path dir(argv[2]);
    Model m = readXps(argv[1]);
    Gaze gaze(m);
    std::vector<std::string> names(m.bones.size());
    for (const auto &[name, id] : m.ids) names[id] = name;
    std::ofstream rig(dir / "rig.tsv");
    rig << std::setprecision(12);
    for (size_t i = 0; i < names.size(); ++i) {
        const auto &bone = m.bones[i];
        auto pivot = bone.rest_T.translation();
        Eigen::Quaterniond pose(euler_angles_to_transform(bone.xzx).rotation());
        rig << names[i] << '\t' << bone.parent_index << '\t' << pivot.transpose()
            << '\t' << pose.coeffs().transpose() << '\n';
    }

    auto write = [&](const char *name, const auto &values) {
        std::ofstream file(dir / name, std::ios::binary);
        file.write(reinterpret_cast<const char *>(values.data()), values.size() * sizeof(values[0]));
        if (!file) throw std::runtime_error("Could not write geometry");
    };
    static_assert(sizeof(Vertex) == 12 * sizeof(float));
    write("vertices.bin", m.vertices);
    write("joints.bin", m.influences);
    write("weights.bin", m.fractions);
    std::ofstream surfaces(dir / "surfaces.tsv");
    for (size_t i = 0; i < m.surfaces.size(); ++i) {
        const auto &s = m.surfaces[i];
        auto name = "indices-" + std::to_string(i) + ".bin";
        write(name.c_str(), s.triangles);
        surfaces << name << '\t' << s.name;
        for (const auto &map : s.maps) surfaces << '\t' << map;
        surfaces << '\n';
    }
    return 0;
} catch (const std::exception &e) {
    std::cerr << e.what() << '\n';
    return 1;
}
