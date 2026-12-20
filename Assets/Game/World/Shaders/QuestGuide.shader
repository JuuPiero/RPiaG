Shader "Cloudvale/Quest Guide" {
  Properties {
    [HDR] _Color ("Color", Color) = (2.2, 1.35, 0.5, 1)
    [HDR] _CoreColor ("Core", Color) = (3.2, 2.5, 1.4, 1)
    _Speed ("Flow Speed (m/s)", Float) = 2.4
    _Spacing ("Pulse Spacing (m)", Float) = 2.6
    _Lift ("Pull Toward Camera", Float) = 0.55
  }
  Pipeline 3D
  Blend SrcAlpha One
  ZWrite Off
  Cull Off
  Fog Off
  Queue Transparent+20
  GLSLPROGRAM
  // The quest guide trail (QuestGuide.ts): uv.x = metres left to the target, uv.y = 0..1 across the ribbon;
  // uv.y 2..3 = the light pillar on the target (bottom..top). Vertex alpha = fades. Additive HDR: bloom glows.
  float cvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec4 frag(vec2 uv) {
    float a = vertexColor().a;
    if (uv.y > 1.5) {
      float h = clamp(uv.y - 2.0, 0.0, 1.0), x = abs(uv.x - 0.5) * 2.0;
      float shimmer = 0.7 + 0.3 * sin(h * 16.0 - _Time.y * 3.5);
      float k = (exp(-x * x * 10.0) + exp(-x * x * 2.5) * 0.25) * pow(1.0 - h, 1.5) * smoothstep(0.0, 0.06, h) * shimmer;
      return vec4(mix(_Color.rgb, _CoreColor.rgb, exp(-x * x * 30.0)) * k, a);
    }
    float d = uv.y * 2.0 - 1.0;
    float body = exp(-d * d * 4.0) * 0.28;
    float core = exp(-d * d * 55.0) * 0.55;
    // chevrons pointing at the target, flowing toward it (uv.x falls toward the target)
    float c = fract((uv.x + _Time.y * _Speed - abs(d) * 0.55) / _Spacing);
    float pulse = smoothstep(0.0, 0.05, c) * (1.0 - smoothstep(0.05, 0.32, c)) * exp(-d * d * 1.6) * 0.95;
    // a few twinkling motes
    vec2 cell = floor(vec2(uv.x * 5.0, uv.y * 3.0));
    float tw = cvHash(cell + floor(_Time.y * 2.0));
    float mote = step(0.965, tw) * exp(-d * d * 3.0) * (0.5 + 0.5 * sin(_Time.y * 9.0 + tw * 40.0));
    float k = body + core + pulse + mote * 0.6;
    return vec4(mix(_Color.rgb, _CoreColor.rgb, clamp(core * 1.6 + pulse * 0.5, 0.0, 1.0)) * k, a);
  }
  ENDGLSL
  VERTEXPROGRAM
  // pulled toward the camera so the grass doesn't swallow the ribbon
  vec3 vert(vec3 position, vec3 normal) {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    w += normalize(cameraPosition - w) * _Lift;
    return (inverse(modelMatrix) * vec4(w, 1.0)).xyz;
  }
  ENDVERTEX
}
