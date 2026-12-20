Shader "Cloudvale/Painted" {
  Properties {
    _Color ("Color", Color) = (1, 1, 1, 1)
    _MainTex ("Texture", 2D) = "white" {}
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
    _PaintTex ("Paint Noise", 2D) = "gray" {}
    _PaintScale ("Paint Scale (1/m)", Float) = 0.45
    _PaintAmount ("Paint Amount", Range(0, 0.5)) = 0.14
    _RimColor ("Rim Color", Color) = (1, 0.92, 0.75, 1)
    _Rim ("Rim", Range(0, 1)) = 0.25
    [HDR] _EmissionColor ("Emission", Color) = (0, 0, 0, 1)
  }
  Pipeline 3D
  Lighting Toon
  GLSLPROGRAM
  // Soft cel shading (a wide ramp: almost Lambert), colors broken up by a world-space paint noise, warm rim.
  void surf(Input IN, inout SurfaceOutput o) {
    vec4 c = mainTex(IN.uv) * _Color;
    vec3 n = normalize(IN.worldNormal);
    vec3 a = abs(n);
    vec2 p = a.y > max(a.x, a.z) ? IN.worldPos.xz : (a.x > a.z ? IN.worldPos.zy : IN.worldPos.xy);
    float pn = texture2D(_PaintTex, p * _PaintScale).r;
    c.rgb *= 1.0 + (pn - 0.5) * 2.0 * _PaintAmount;
    o.Albedo = c.rgb;
    o.Alpha = c.a;
    vec3 l = normalize(_WorldSpaceLightPos0.xyz);
    float rim = pow(1.0 - max(dot(IN.viewDir, n), 0.0), 3.0) * max(dot(n, l), 0.0);
    o.Emission = _RimColor.rgb * c.rgb * rim * _Rim + _EmissionColor.rgb;
  }
  ENDGLSL
}
