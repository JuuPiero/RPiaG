Shader "Cloudvale/Blob Shadow" {
  Properties {
    _MainTex ("Blob", 2D) = "white" {}
    _Color ("Color", Color) = (0.1, 0.08, 0.12, 0.55)
    _Lift ("Pull Toward Camera", Float) = 0.4
  }
  Pipeline 3D
  Blend Alpha
  ZWrite Off
  Queue Transparent-10
  Offset -1, -1
  GLSLPROGRAM
  // Soft contact shadow under a character's feet (the sun shadow comes from the actor's ShadowCaster quad).
  vec4 frag(vec2 uv) { vec4 t = mainTex(uv); return vec4(_Color.rgb, t.a * _Color.a); }
  ENDGLSL
  VERTEXPROGRAM
  // pulled a little toward the camera so the grass blades around the feet don't swallow it
  vec3 vert(vec3 position, vec3 normal) {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    w += normalize(cameraPosition - w) * _Lift;
    return (inverse(modelMatrix) * vec4(w, 1.0)).xyz;
  }
  ENDVERTEX
}
