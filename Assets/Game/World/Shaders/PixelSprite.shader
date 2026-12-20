Shader "Cloudvale/Pixel Sprite" {
  Properties {
    _MainTex ("Sheet", 2D) = "white" {}
    _Frame ("Frame (u, v, w, h)", Vector) = (0, 0, 1, 1)
    _Color ("Tint", Color) = (1, 1, 1, 1)
    _Flash ("Flash", Range(0, 1)) = 0
    _FlashColor ("Flash Color", Color) = (1, 1, 1, 1)
    _SelfLight ("Self Light", Range(0, 1)) = 0.42
    _Cutoff ("Alpha Cutoff", Range(0, 1)) = 0.5
    _FlipX ("Flip X", Float) = 0
    _Lift ("Pull Toward Camera", Float) = 0.7
  }
  Pipeline 3D
  Lighting Lambert
  Cull Off
  GLSLPROGRAM
  // A pixel-art character on a billboard quad: one frame of the sheet (point filtered), alpha-tested, lit by the
  // sun (receives tree / roof shadows) with a little self light so the sprites stay readable in the shade.
  void surf(Input IN, inout SurfaceOutput o) {
    vec2 uv = IN.uv;
    if (_FlipX > 0.5) uv.x = 1.0 - uv.x;
    vec4 c = texture2D(_MainTex, _Frame.xy + uv * _Frame.zw) * _Color;
    clip(c.a - _Cutoff);
    vec3 base = mix(c.rgb, _FlashColor.rgb, _Flash);
    o.Albedo = base * 0.85;
    o.WorldNormal = normalize(vec3(0.0, 0.55, 0.0) + normalize(IN.viewDir));
    o.Emission = base * _SelfLight + _FlashColor.rgb * _Flash * 0.6;
    o.Alpha = 1.0;
  }
  ENDGLSL
  VERTEXPROGRAM
  // pulled toward the camera (depth only, the projection keeps its place on screen up to perspective): the feet
  // stay above the grass blades and in front of the contact shadow, which is pulled less
  vec3 vert(vec3 position, vec3 normal) {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    w += normalize(cameraPosition - w) * _Lift;
    return (inverse(modelMatrix) * vec4(w, 1.0)).xyz;
  }
  ENDVERTEX
}
