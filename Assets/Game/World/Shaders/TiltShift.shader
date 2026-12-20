Shader "Cloudvale/Tilt Shift" {
  Properties {
    _MainTex ("Image", 2D) = "white" {}
    _Center ("Focus Center (0..1, from the bottom)", Range(0, 1)) = 0.45
    _Band ("Focus Band", Range(0, 1)) = 0.2
    _Blur ("Blur (px)", Range(0, 8)) = 3.5
    _Warmth ("Warm Glow", Range(0, 1)) = 0.12
  }
  Pipeline 3D
  ZWrite Off
  GLSLPROGRAM
  // The diorama look: the image sharp in a horizontal band around the party, blurred above and below (a
  // golden-angle disc blur growing with the distance from the band); a faint warm lift in the highlights.
  vec4 frag(vec2 uv) {
    vec2 px = 1.0 / _ScreenParams.xy;
    float d = max(abs(uv.y - _Center) - _Band, 0.0) / max(1.0 - _Band, 0.001);
    float r = smoothstep(0.0, 0.8, d) * _Blur;
    vec3 acc = mainTex(uv).rgb;
    float w = 1.0;
    if (r > 0.25) {
      for (int i = 1; i < 20; i++) {
        float fi = float(i);
        float a = fi * 2.39996;
        float rr = sqrt(fi / 19.0) * r;
        acc += mainTex(uv + vec2(cos(a), sin(a)) * rr * px).rgb;
        w += 1.0;
      }
    }
    vec3 c = acc / w;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c += vec3(1.0, 0.72, 0.42) * smoothstep(0.55, 1.0, l) * _Warmth;
    return vec4(c, 1.0);
  }
  ENDGLSL
}
