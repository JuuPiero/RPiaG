Shader "Cloudvale/River" {
  Properties {
    _ShallowColor ("Shallow Color", Color) = (0.3, 0.62, 0.6, 1)
    _DeepColor ("Deep Color", Color) = (0.1, 0.3, 0.46, 1)
    _DepthRange ("Depth Range (m)", Float) = 1.4
    _SkyColor ("Reflected Sky", Color) = (0.62, 0.78, 0.92, 1)
    _Reflect ("Reflection", Range(0, 1)) = 0.35
    _FoamColor ("Foam Color", Color) = (0.95, 0.97, 0.96, 1)
    _FoamDepth ("Foam Depth (m)", Range(0, 0.5)) = 0.12
    _NoiseTex ("Noise", 2D) = "gray" {}
    _NoiseScale ("Noise Scale (1/m)", Float) = 0.08
    _Flow ("Flow (m/s along x)", Float) = 0.6
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
  }
  Pipeline 3D
  Lighting Toon
  Blend Alpha
  ZWrite Off
  Queue Transparent
  GLSLPROGRAM
  // River on a flat strip: uv2.x = water depth at the vertex. Color by depth, drifting streaks along the flow,
  // shore foam, sky reflection at grazing angles; receives the shadows of trees and the bridge.
  void surf(Input IN, inout SurfaceOutput o) {
    float t = _Time.y;
    vec2 p = IN.worldPos.xz * _NoiseScale;
    vec4 a = texture2D(_NoiseTex, p * vec2(0.5, 1.4) + vec2(t * _Flow * _NoiseScale, 0.0));
    vec4 b = texture2D(_NoiseTex, p * vec2(0.8, 1.9) + vec2(t * _Flow * _NoiseScale * 1.6, 0.37));
    float depth = IN.uv2.x;
    float dd = clamp(depth / _DepthRange + (a.r - 0.5) * 0.25, 0.0, 1.0);
    vec3 col = mix(_ShallowColor.rgb, _DeepColor.rgb, smoothstep(0.0, 1.0, dd));
    vec3 v = normalize(IN.viewDir);
    float f = 1.0 - clamp(v.y, 0.0, 1.0);
    col = mix(col, _SkyColor.rgb, smoothstep(0.55, 0.9, f) * _Reflect);
    float g = a.g - b.g;
    float streak = (1.0 - smoothstep(0.01, 0.01 + fwidth(g) * 1.5, abs(g))) * smoothstep(0.45, 0.6, b.r) * 0.8;
    float edge = 1.0 - smoothstep(_FoamDepth - 0.02, _FoamDepth + 0.03, depth + (b.g - 0.5) * 0.1);
    float foam = max(edge, streak);
    o.Albedo = mix(col, _FoamColor.rgb, foam);
    o.Alpha = max(mix(0.55, 0.92, smoothstep(0.0, 0.8, depth)), foam);
  }
  ENDGLSL
}
