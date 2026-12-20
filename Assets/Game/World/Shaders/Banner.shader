Shader "Cloudvale/Banner" {
  Properties {
    _MainTex ("Heraldry", 2D) = "white" {}
    _Color ("Color", Color) = (1, 1, 1, 1)
    _Wave ("Wave", Range(0, 0.3)) = 0.12
    _Top ("Crossbar Height (object)", Float) = 4.4
  }
  Pipeline 3D
  Lighting Lambert
  Cull Off
  GLSLPROGRAM
  // Painted cloth: the heraldry texture, a soft sheen on the folds.
  void surf(Input IN, inout SurfaceOutput o) {
    vec4 c = mainTex(IN.uv) * _Color;
    o.Albedo = c.rgb;
    o.Alpha = 1.0;
    o.Emission = c.rgb * 0.12;
  }
  ENDGLSL
  VERTEXPROGRAM
  // the cloth hangs from the crossbar: the lower, the more it waves in the wind
  vec3 vert(vec3 position, vec3 normal) {
    float h = clamp((_Top - position.y) / 2.4, 0.0, 1.0);
    float t = _Time.y * 2.1 + position.y * 1.7 + position.x * 0.8;
    float w = (sin(t) * 0.65 + sin(t * 2.37 + 1.3) * 0.35) * h * h * _Wave;
    return position + vec3(w * 0.25, 0.0, w);
  }
  ENDVERTEX
}
