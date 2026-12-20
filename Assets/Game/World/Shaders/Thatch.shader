Shader "Cloudvale/Thatch" {
  Properties {
    _Color ("Straw", Color) = (0.78, 0.62, 0.36, 1)
    _Dark ("Straw Dark", Color) = (0.48, 0.36, 0.2, 1)
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
    _PaintTex ("Paint Noise", 2D) = "gray" {}
  }
  Pipeline 3D
  Lighting Toon
  GLSLPROGRAM
  // Straw: streaks running down the roof (uv.y = down the slope), rows of bundles, darker under the eaves.
  uniform float _Wetness;
  uniform float _Snow;
  void surf(Input IN, inout SurfaceOutput o) {
    vec2 uv = IN.uv;
    float streak = texture2D(_PaintTex, vec2(uv.x * 3.1, uv.y * 0.35)).r;
    float fine = texture2D(_PaintTex, vec2(uv.x * 11.0, uv.y * 0.9 + 0.3)).r;
    float rows = smoothstep(0.15, 0.6, fract(uv.y * 1.6 + streak * 0.3));
    float k = clamp(streak * 0.55 + fine * 0.45, 0.0, 1.0) * mix(0.7, 1.0, rows);
    vec3 c = mix(_Dark.rgb, _Color.rgb, k);
    c *= mix(0.78, 1.05, smoothstep(0.0, 0.45, IN.uv2.x) * smoothstep(1.0, 0.55, IN.uv2.x) + 0.25);
    // soaked straw (rain): darker and browner; snow lies on the slopes, thinner on the streaks
    c *= mix(vec3(1.0), vec3(0.62, 0.6, 0.56), _Wetness);
    float up = normalize(IN.worldNormal).y;
    float snow = smoothstep(0.15, 0.45, up) * clamp(_Snow * 1.5 - streak * 0.5, 0.0, 1.0);
    c = mix(c, vec3(0.9, 0.93, 0.98), snow);
    o.Albedo = c;
    o.Alpha = 1.0;
  }
  ENDGLSL
}
