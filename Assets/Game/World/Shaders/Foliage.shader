Shader "Cloudvale/Foliage" {
  Properties {
    _MainTex ("Leaves (atlas)", 2D) = "white" {}
    _Color ("Color", Color) = (1, 1, 1, 1)
    _TopColor ("Top Tint", Color) = (1.12, 1.06, 0.72, 1)
    _BottomColor ("Bottom Tint", Color) = (0.56, 0.7, 0.72, 1)
    _Variation ("Clump Variation", Range(0, 0.5)) = 0.16
    _Cutoff ("Alpha Cutoff", Range(0, 1)) = 0.5
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
    _RimColor ("Rim Color", Color) = (1, 0.92, 0.6, 1)
    _Rim ("Rim", Range(0, 1)) = 0.45
    _Sway ("Wind Sway", Range(0, 0.1)) = 0.018
    _SwayFrom ("Sway Start Height", Float) = 1
    _SwaySpeed ("Sway Speed", Float) = 1.1
  }
  Pipeline 3D
  Lighting Toon
  GLSLPROGRAM
  uniform float _Wetness;
  uniform float _Snow;
  void surf(Input IN, inout SurfaceOutput o) {
    vec4 c = mainTex(IN.uv);
    clip(c.a - _Cutoff);
    vec3 tint = mix(_BottomColor.rgb, _TopColor.rgb, smoothstep(0.0, 1.0, IN.uv2.x));
    tint *= 1.0 + (IN.uv2.y - 0.5) * 2.0 * _Variation;
    o.Albedo = c.rgb * _Color.rgb * tint * (1.0 - 0.18 * _Wetness);
    // snow caps on the upper clumps (uv2.x = height in the crown)
    float cap = smoothstep(0.1, 0.6, normalize(IN.worldNormal).y * 0.6 + IN.uv2.x * 0.7 - 0.25 + (c.g - 0.4) * 0.4);
    o.Albedo = mix(o.Albedo, vec3(0.88, 0.92, 0.98), cap * clamp(_Snow * 1.3, 0.0, 0.9));
    o.Alpha = c.a;
    vec3 n = normalize(IN.worldNormal);
    vec3 l = normalize(_WorldSpaceLightPos0.xyz);
    float rim = pow(1.0 - max(dot(IN.viewDir, n), 0.0), 2.5) * max(dot(n, l), 0.0);
    o.Emission = _RimColor.rgb * o.Albedo * rim * _Rim;
  }
  ENDGLSL
  VERTEXPROGRAM
  vec3 vert(vec3 position, vec3 normal) {
    vec3 o = vec3(0.0);
  #ifdef USE_INSTANCING
    o = instanceMatrix[3].xyz;
  #endif
    float t = _Time.y * _SwaySpeed + o.x * 0.13 + o.z * 0.09;
    float h = max(position.y - _SwayFrom, 0.0);
    float sway = (sin(t) * 0.7 + sin(t * 2.31 + 1.7) * 0.3) * h * _Sway;
    float flutter = sin(_Time.y * 5.3 + dot(position, vec3(2.1, 1.3, 1.7))) * 0.03 * min(h, 1.0);
    return position + vec3(sway + flutter, flutter * 0.5, sway * 0.45 - flutter);
  }
  ENDVERTEX
}
