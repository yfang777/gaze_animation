// Compute Blinn-Phong Shading given a material specification, a point on a
// surface and a light direction. Assume the light is white and has a low
// ambient intensity.
//
// Inputs:
//   ka  rgb ambient color
//   kd  rgb diffuse color
//   ks  rgb specular color
//   p  specular exponent (shininess)
//   n  unit surface normal direction
//   v  unit direction from point on object to eye
//   l  unit light direction
// Returns rgb color
vec3 blinn_phong(
  vec3 ka,
  vec3 kd,
  vec3 ks,
  float p,
  vec3 n,
  vec3 v,
  vec3 l)
{
  // n, v, and l are unit vectors in camera space. This expands dot(n,l).
  // Clamp negative values so a light behind the surface adds no diffuse light.
  float diffuse = clamp(n.x*l.x + n.y*l.y + n.z*l.z, 0.0, 1.0);
  float specular = 0.0;
  vec3 half_sum = v + l;
  if (diffuse > 0.0 && length(half_sum) > 0.000001)
  {
    // h is halfway between the eye and light directions. The guard above
    // avoids normalizing zero when v=-l and skips highlights on the unlit side.
    vec3 h = normalize(half_sum);
    float n_dot_h = clamp(n.x*h.x + n.y*h.y + n.z*h.z, 0.0, 1.0);
    // Larger p gives a tighter highlight. The check also avoids pow(0,0).
    if (n_dot_h > 0.0)
    {
      specular = pow(n_dot_h, p);
    }
  }

  // Ambient + diffuse + specular. I use 0.1 ambient and a unit white light.
  return 0.1 * ka + diffuse * kd + specular * ks;
}


