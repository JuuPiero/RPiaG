Shader "Cloudvale/Glow" {
  Properties {
    [HDR] _Color ("Color", Color) = (2.4, 1.6, 0.7, 1)
    _Pulse ("Pulse", Range(0, 1)) = 0.15
  }
  Pipeline 3D
  GLSLPROGRAM
  // Unlit HDR glow (lantern cores, embers): bloom makes the halo.
  vec4 frag(vec2 uv) {
    float p = 1.0 + sin(_Time.y * 2.3 + vWorldPos.x * 0.7) * _Pulse;
    return vec4(_Color.rgb * p, 1.0);
  }
  ENDGLSL
}
