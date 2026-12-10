// Shader của trò "Trái Đất ra đời". Màu viết theo sRGB rồi đổi sang tuyến tính (hàm lin) cho dễ chỉnh.

const NOISE = /* glsl */ `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 5; i++) {
    s += a * noise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / 0.97;
}
float fbm3(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    s += a * noise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s / 0.875;
}
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
`

/** Cắt một góc (hình nêm từ cực bắc xuống cực nam) quanh hướng uCutDir, nửa góc uCut. */
const CUT = /* glsl */ `
uniform float uCut;
uniform vec3 uCutDir;
void cutaway(vec3 rel) {
  if (uCut < 0.001) return;
  vec2 h = rel.xz;
  float l = length(h);
  if (l < 1e-4) return;
  float a = acos(clamp(dot(h / l, normalize(uCutDir.xz)), -1.0, 1.0));
  if (a < uCut) discard;
}
`

const SPHERE_VERT = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vLocal = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const PLANET_VERT = SPHERE_VERT

export const PLANET_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tP0;
uniform sampler2D tP1;
uniform sampler2D tAux;
uniform mat3 uRot[7];
uniform vec3 uSun;
uniform vec3 uCenter;
uniform float uTime;
uniform float uMolten;
uniform float uGlow;
uniform float uSea;
uniform float uCont;
uniform float uVeg;
uniform float uIceLat;
uniform float uGlacier;
uniform float uArid;
uniform float uCity;
uniform float uDust;
uniform float uOxygen;
uniform vec3 uAtmoColor;
uniform float uAtmo;
uniform float uImpact;
uniform vec3 uImpactDir;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
${NOISE}
${CUT}

vec2 eqUV(vec3 q) {
  return vec2(atan(-q.z, q.x) * 0.1591549 + 0.5, 0.5 - asin(clamp(q.y, -1.0, 1.0)) * 0.3183099);
}

vec3 bump(vec3 pos, vec3 n, float h) {
  vec3 sx = dFdx(pos);
  vec3 sy = dFdy(pos);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - grad);
}

void main() {
  cutaway(vWorld - uCenter);
  vec3 p = normalize(vLocal);

  // Mảng lục địa nào phủ điểm này (sau khi trôi), và toạ độ ngày nay của điểm đó trên mảng.
  float lod = max(0.0, log2(length(fwidth(p)) * 2048.0 * 0.1591549 + 1e-6));
  float best = 0.0;
  float shelf = 0.0;
  float bestId = -1.0;
  vec3 bq = p;
  if (uCont > 0.001) {
    for (int i = 0; i < 7; i++) {
      vec3 q = uRot[i] * p;
      vec2 uv = eqUV(q);
      vec4 m = vec4(float(i == 0 || i == 4), float(i == 1 || i == 5), float(i == 2 || i == 6), float(i == 3));
      float c;
      float s;
      if (i < 4) {
        c = dot(textureLod(tP0, uv, lod), m);
        s = dot(textureLod(tP0, uv, lod + 4.5), m);
      } else {
        c = dot(textureLod(tP1, uv, lod), m);
        s = dot(textureLod(tP1, uv, lod + 4.5), m);
      }
      shelf = max(shelf, s);
      if (c > best) {
        best = c;
        bq = q;
        bestId = float(i);
      }
    }
  }
  vec4 aux = texture2D(tAux, eqUV(bq)) * uCont;

  float detail = fbm(bq * 6.0);
  float fine = fbm3(bq * 26.0);
  float landF = best + (fbm3(bq * 14.0) - 0.5) * 0.42;
  float Hc = landF + 0.18;
  float Hi = fbm(p * 2.2 + 5.0) * 0.8 + fbm3(p * 9.0) * 0.2;
  float H = mix(Hi, Hc, uCont);
  float seaLevel = mix(-0.05, 0.68, uSea);
  float water = 1.0 - smoothstep(seaLevel - 0.01, seaLevel + 0.01, H);
  float lat = abs(asin(clamp(p.y, -1.0, 1.0))) * 57.29578;

  // Đất liền.
  vec3 volcanic = lin(mix(vec3(0.16, 0.14, 0.13), vec3(0.30, 0.26, 0.23), detail));
  vec3 barren = lin(mix(vec3(0.45, 0.37, 0.30), vec3(0.64, 0.52, 0.40), detail));
  barren = mix(barren, lin(vec3(0.62, 0.40, 0.28)), smoothstep(0.5, 0.75, fine) * 0.5);
  float L = lat + (detail - 0.5) * 16.0;
  vec3 g = mix(lin(vec3(0.16, 0.29, 0.11)), lin(vec3(0.42, 0.45, 0.22)), smoothstep(10.0, 22.0, L));
  g = mix(g, lin(vec3(0.24, 0.36, 0.15)), smoothstep(30.0, 40.0, L));
  g = mix(g, lin(vec3(0.15, 0.24, 0.13)), smoothstep(48.0, 56.0, L));
  g = mix(g, lin(vec3(0.46, 0.44, 0.37)), smoothstep(62.0, 70.0, L));
  float dryBand = smoothstep(12.0, 20.0, L) * (1.0 - smoothstep(34.0, 42.0, L));
  float interior = aux.r;
  float arid = max(aux.b, uArid * smoothstep(0.08, 0.45, interior) * (0.4 + dryBand));
  arid = smoothstep(0.38, 0.62, arid + (fine - 0.5) * 0.35);
  vec3 desert = lin(mix(vec3(0.86, 0.71, 0.49), vec3(0.74, 0.55, 0.36), fine));
  vec3 veg = mix(g, desert, arid) * (0.85 + 0.3 * detail);
  vec3 landCol = mix(barren, veg, uVeg);
  float mtn = aux.g;
  landCol = mix(landCol, lin(vec3(0.44, 0.39, 0.34)) * (0.8 + 0.4 * fine), smoothstep(0.25, 0.7, mtn) * 0.85);
  float snow = smoothstep(0.74, 0.88, mtn * 0.85 + (fine - 0.5) * 0.3 + max(0.0, lat - 24.0) / 90.0);
  landCol = mix(landCol, lin(vec3(0.95, 0.96, 0.98)), snow);
  landCol = mix(volcanic, landCol, uCont);

  // Biển.
  vec3 deep = mix(lin(vec3(0.07, 0.20, 0.19)), lin(vec3(0.03, 0.11, 0.27)), uOxygen);
  vec3 shallow = mix(lin(vec3(0.20, 0.40, 0.33)), lin(vec3(0.10, 0.38, 0.52)), uOxygen);
  float shelfAmt = max(smoothstep(0.03, 0.4, shelf) * uCont, (1.0 - uCont) * smoothstep(seaLevel - 0.07, seaLevel, H));
  vec3 ocean = mix(deep, shallow, shelfAmt * 0.8);

  vec3 col = mix(landCol, ocean, water);

  // Băng.
  float iceN = (fine - 0.5) * 10.0 + (detail - 0.5) * 9.0;
  float landIce = smoothstep(uIceLat - 1.5, uIceLat + 1.5, lat + iceN);
  float seaIce = smoothstep(uIceLat + 2.5, uIceLat + 5.5, lat + iceN);
  float plat = asin(clamp(bq.y, -1.0, 1.0)) * 57.29578;
  float plon = atan(-bq.z, bq.x) * 57.29578;
  float green = float(bestId == 0.0) * step(59.5, plat) * step(-75.0, plon) * step(plon, -10.0);
  float glac = uGlacier * step(0.3, best) * max(float(bestId == 6.0), green);
  float ice = max(mix(landIce, seaIce, water), glac * (1.0 - water));
  col = mix(col, lin(mix(vec3(0.84, 0.89, 0.95), vec3(0.97, 0.98, 1.0), fine)), ice);

  // Vỏ đá còn nóng: vết nứt và miệng núi lửa phát sáng.
  float ridge = 1.0 - abs(fbm(p * 4.5 + 3.0) * 2.0 - 1.0);
  float crack = smoothstep(0.9, 0.985, ridge) * (0.6 + 0.4 * sin(uTime * 2.0 + p.x * 20.0));
  float vents = smoothstep(0.74, 0.8, fbm3(p * 3.0 + 11.0)) * (0.7 + 0.3 * sin(uTime * 3.0 + p.y * 30.0));
  vec3 emit = vec3(1.0, 0.28, 0.04) * (crack * 1.6 + vents * 2.2) * uGlow * (1.0 - water) * (1.0 - ice);

  // Biển đá nóng chảy.
  vec3 wq = p * 3.0 + vec3(fbm3(p * 2.0 + uTime * 0.03), fbm3(p * 2.0 + 4.0 - uTime * 0.025), 0.0) * 1.6;
  float lv = fbm(wq + vec3(0.0, uTime * 0.04, 0.0));
  vec3 lava = mix(vec3(0.08, 0.01, 0.0), vec3(1.0, 0.25, 0.02), smoothstep(0.35, 0.62, lv));
  lava = mix(lava, vec3(1.0, 0.75, 0.3), smoothstep(0.6, 0.78, lv));
  col = mix(col, lin(vec3(0.12, 0.05, 0.03)), uMolten);
  emit = mix(emit, lava * 2.2, uMolten);

  // Va chạm lớn: vùng quanh chỗ va chạm đỏ rực.
  float hit = smoothstep(0.55, 1.0, dot(p, uImpactDir)) * uImpact;
  emit += vec3(1.0, 0.45, 0.1) * hit * 3.0 * (0.7 + 0.3 * lv);

  col = mix(col, lin(vec3(0.36, 0.33, 0.30)), uDust * 0.75);

  // Ánh sáng.
  vec3 n0 = normalize(vNormalW);
  // Chỉ dùng phần thay đổi chậm để làm gồ ghề, tránh lấm chấm ở bờ biển.
  float inland = smoothstep(0.55, 0.95, shelf) * (1.0 - water) * uCont + (1.0 - uCont) * smoothstep(seaLevel, seaLevel + 0.1, H);
  float hgt = inland * (detail * 0.45 + mtn * 1.3) * (1.0 - uMolten) * (1.0 - ice * 0.7);
  vec3 n = bump(vWorld, n0, hgt * 0.012);
  vec3 Ls = normalize(uSun);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndl = dot(n, Ls);
  float diff = max(ndl, 0.0) * 0.92 + max(ndl + 0.15, 0.0) / 1.15 * 0.08;
  float day = smoothstep(-0.08, 0.25, dot(n0, Ls));
  vec3 Hv = normalize(Ls + V);
  float nh = max(dot(n0, Hv), 0.0);
  float spec = (pow(nh, 260.0) * 0.55 + pow(nh, 40.0) * 0.05) * water * (1.0 - ice) * (1.0 - uMolten);
  vec3 color = col * (diff * 1.25 * (1.0 - uDust * 0.6) + 0.03) + vec3(1.0, 0.94, 0.84) * spec * day;
  // Mép ngày đêm: nắng chiều ửng cam.
  float ndl0 = dot(n0, Ls);
  float duskS = smoothstep(-0.02, 0.1, ndl0) * (1.0 - smoothstep(0.1, 0.38, ndl0));
  color *= mix(vec3(1.0), vec3(1.3, 0.8, 0.55), duskS * 0.55 * uOxygen * uAtmo);

  // Đèn thành phố ban đêm.
  float speck = noise3(bq * 420.0) * 0.6 + noise3(bq * 130.0) * 0.4;
  float town = aux.a * smoothstep(0.62 - aux.a * 0.25, 0.85 - aux.a * 0.25, speck) + aux.a * aux.a * 0.08;
  float lights = town * (1.0 - water) * (1.0 - ice) * uCity * (1.0 - day);
  color += vec3(1.0, 0.72, 0.38) * lights * 2.2;

  color += emit;

  // Lớp khí quyển mỏng nhìn thấy ở mép.
  float fres = pow(1.0 - max(dot(n0, V), 0.0), 3.0);
  color += uAtmoColor * fres * uAtmo * (0.08 + day) * 0.9;
  color = mix(color, uAtmoColor * diff, 0.06 * uAtmo);

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export const CLOUD_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun;
uniform vec3 uCenter;
uniform float uTime;
uniform float uCloud;
uniform float uGray;
uniform float uFlash;
uniform vec3 uFlashDir;
uniform float uDust;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
${NOISE}
${CUT}
#ifdef SHADOW
uniform vec3 uSunLocal;
#endif
void main() {
  cutaway(vWorld - uCenter);
  vec3 p = normalize(vLocal);
  #ifdef SHADOW
  // Bóng mây trên mặt đất: lấy mây ở phía Mặt Trời một chút (mây cao hơn mặt đất), xa hơn khi nắng xiên.
  float sl = dot(p, uSunLocal);
  p = normalize(p + (uSunLocal - p * sl) * (0.012 / max(sl, 0.3)));
  #endif
  float t = uTime * 0.012;
  vec3 w = vec3(fbm3(p * 1.6 + vec3(t, 0.0, 0.0)), fbm3(p * 1.6 + vec3(7.0, t, 3.0)), fbm3(p * 1.6 + vec3(2.0, 5.0, t))) - 0.5;
  float n = fbm(p * 3.2 + w * 2.2 + vec3(t * 0.6, 0.0, 0.0));
  float latBand = cos(asin(clamp(p.y, -1.0, 1.0)) * 6.0) * 0.06;
  float th = mix(0.78, 0.3, uCloud);
  float a = smoothstep(th, th + 0.16, n + latBand);
  a *= 0.65 + 0.35 * fbm3(p * 16.0 + w);
  a = max(a, uDust * 0.85 * (0.6 + 0.4 * n));
  vec3 n0 = normalize(vNormalW);
  float ndl = dot(n0, normalize(uSun));
  #ifdef SHADOW
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * 0.42 * smoothstep(0.0, 0.25, ndl) * (1.0 - uDust));
  return;
  #endif
  // Ánh sáng ôm qua mép tối một chút; lõi mây dày sáng hơn rìa mỏng; mép ngày đêm ửng cam như hoàng hôn.
  float diff = clamp((ndl + 0.18) / 1.18, 0.0, 1.0);
  diff *= diff;
  float thick = smoothstep(th, th + 0.45, n + latBand);
  vec3 base = mix(vec3(1.0), lin(vec3(0.52, 0.52, 0.55)), uGray);
  base = mix(base, lin(vec3(0.42, 0.36, 0.30)), uDust);
  base *= 0.8 + 0.25 * thick;
  float dusk = smoothstep(-0.1, 0.08, ndl) * (1.0 - smoothstep(0.08, 0.4, ndl));
  base *= mix(vec3(1.0), vec3(1.25, 0.72, 0.48), dusk * 0.7 * (1.0 - uGray) * (1.0 - uDust));
  vec3 col = base * (diff * 1.2 + 0.02);
  float f = uFlash * smoothstep(0.93, 1.0, dot(p, uFlashDir));
  col += vec3(0.75, 0.82, 1.0) * f * 4.0;
  gl_FragColor = vec4(col, clamp(a * 0.95 + f * 0.5, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export const CLOUD_VERT = SPHERE_VERT

/** Quầng khí quyển: theo khoảng cách gần nhất của tia nhìn tới tâm hành tinh. */
export const ATMO_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSun;
uniform vec3 uCenter;
uniform vec3 uColor;
uniform float uStrength;
uniform float uOuter;
uniform float uWarm;
varying vec3 vWorld;
void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  float t = dot(uCenter - cameraPosition, dir);
  vec3 pc = cameraPosition + dir * t;
  float d = length(pc - uCenter);
  float g = d < 1.0 ? pow(d, 12.0) * 0.55 : pow(clamp(1.0 - (d - 1.0) / (uOuter - 1.0), 0.0, 1.0), 2.4);
  float sd = dot(normalize(pc - uCenter), normalize(uSun));
  float sunF = smoothstep(-0.45, 0.5, sd);
  // Vùng chạng vạng ở mép ngày đêm: bầu trời xanh ngả cam.
  float dusk = smoothstep(-0.4, -0.05, sd) * (1.0 - smoothstep(-0.05, 0.4, sd));
  vec3 c = mix(uColor, vec3(1.0, 0.42, 0.16) * max(max(uColor.r, uColor.g), uColor.b) * 1.3, dusk * 0.75 * uWarm);
  gl_FragColor = vec4(c * g * sunF * uStrength, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export const ATMO_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

/** Mặt cắt bên trong (nửa hình tròn): đá nóng chảy, rồi chia lớp lõi – lớp phủ – vỏ, dòng đối lưu. */
export const INTERIOR_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uLayers;
uniform float uMolten;
uniform float uCrust;
uniform float uSink;
uniform float uConv;
uniform float uSea;
uniform float uSide;
varying vec2 vUv;
${NOISE}

vec3 blobColor(float seg) {
  if (seg < 1.0) return vec3(1.0, 0.85, 0.35);
  if (seg < 2.0) return vec3(1.0, 0.55, 0.15);
  if (seg < 3.0) return vec3(0.45, 0.07, 0.02);
  return vec3(0.8, 0.25, 0.06);
}

void main() {
  vec2 xy = vUv * 2.0 - 1.0;
  float r = length(xy);
  if (r > 1.0) discard;
  float ang = atan(xy.y, xy.x);

  // Đá nóng chảy trộn lẫn.
  vec3 P = vec3(xy * 2.6 + uSide * 7.3, uTime * 0.07);
  float m = fbm(P + vec3(fbm3(vec3(xy * 2.0, uTime * 0.05)) * 2.2));
  vec3 molten = mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.32, 0.03), smoothstep(0.32, 0.6, m));
  molten = mix(molten, vec3(1.0, 0.82, 0.42), smoothstep(0.6, 0.76, m));
  molten *= 1.0 + 0.25 * (1.0 - r);

  // Đã chia lớp.
  float coreR = 0.546 * uLayers;
  float innerR = 0.19 * smoothstep(0.55, 1.0, uLayers);
  float crustW = 0.04 * uCrust;
  vec3 mant = mix(vec3(0.98, 0.42, 0.09), vec3(0.62, 0.15, 0.05), smoothstep(coreR, 0.97, r));
  mant *= 0.82 + 0.36 * fbm(vec3(xy * 5.0 + uSide * 5.1, uTime * 0.04));
  vec3 col = mant;
  float core = 1.0 - smoothstep(coreR - 0.005, coreR + 0.005, r);
  vec3 coreCol = vec3(1.0, 0.62, 0.16) * (0.9 + 0.2 * fbm3(vec3(xy * 8.0, uTime * 0.2)));
  col = mix(col, coreCol, core);
  col = mix(col, vec3(1.0, 0.95, 0.72), 1.0 - smoothstep(innerR - 0.005, innerR + 0.005, r));
  float crust = smoothstep(1.0 - crustW - 0.004, 1.0 - crustW + 0.004, r) * step(0.001, uCrust);
  vec3 crustCol = mix(vec3(0.42, 0.33, 0.27), vec3(0.30, 0.24, 0.20), fbm3(vec3(xy * 30.0, 1.0)));
  crustCol = mix(crustCol, vec3(0.12, 0.35, 0.62), smoothstep(0.988, 0.992, r) * uSea * step(0.5, fbm3(vec3(ang * 4.0, 0.0, 2.0))));
  col = mix(col, crustCol, crust);
  float line = exp(-pow((r - coreR) / 0.004, 2.0)) + exp(-pow((r - innerR) / 0.004, 2.0)) * step(0.01, innerR) +
    exp(-pow((r - (1.0 - crustW)) / 0.003, 2.0)) * step(0.001, uCrust);
  col *= 1.0 - 0.45 * clamp(line, 0.0, 1.0) * uLayers;

  // Giọt sắt nặng chìm dần vào giữa.
  if (uSink > 0.001) {
    for (int i = 0; i < 18; i++) {
      float fi = float(i);
      float a = (hash3(vec3(fi, 1.0, 2.0)) - 0.5) * 3.0;
      float sp = 0.12 + 0.1 * hash3(vec3(fi, 4.0, 5.0));
      float k = fract(uTime * sp + hash3(vec3(fi, 7.0, 3.0)));
      float rr = mix(0.95, max(coreR, 0.05), k);
      vec2 c = rr * vec2(cos(a), sin(a));
      float d = length(xy - c);
      float b = smoothstep(0.03, 0.012, d) * uSink * (1.0 - k * k);
      col = mix(col, vec3(1.0, 0.9, 0.6), b);
    }
  }

  // Dòng đối lưu: đá nóng đi lên, nguội đi rồi chìm xuống, như nồi cháo sôi.
  if (uConv > 0.001) {
    float w = 3.14159 / 4.0;
    for (int j = 0; j < 4; j++) {
      float cj = -1.5708 + w * (float(j) + 0.5);
      float dirS = mod(float(j), 2.0) < 0.5 ? 1.0 : -1.0;
      float a0 = cj - 0.33 * w * dirS;
      float a1 = cj + 0.33 * w * dirS;
      float rb = 0.63;
      float rt = 0.92;
      for (int k = 0; k < 4; k++) {
        float s = fract(uTime * 0.05 + float(k) / 4.0 + float(j) * 0.13);
        float seg = floor(s * 4.0);
        float f = fract(s * 4.0);
        float aa;
        float rr;
        if (seg < 1.0) { aa = a0; rr = mix(rb, rt, f); }
        else if (seg < 2.0) { aa = mix(a0, a1, f); rr = rt; }
        else if (seg < 3.0) { aa = a1; rr = mix(rt, rb, f); }
        else { aa = mix(a1, a0, f); rr = rb; }
        vec2 c = rr * vec2(cos(aa), sin(aa));
        float d = length(xy - c);
        float b = smoothstep(0.05, 0.02, d) * uConv;
        col = mix(col, blobColor(seg), b);
      }
      // Đường vòng mờ để thấy dòng chảy.
      float ra = abs(ang - cj);
      float onSide = smoothstep(0.012, 0.0, abs(ra - 0.33 * w) * r) * step(rb, r) * step(r, rt);
      float onTB = (smoothstep(0.006, 0.0, abs(r - rb)) + smoothstep(0.006, 0.0, abs(r - rt))) * step(ra, 0.33 * w);
      col = mix(col, vec3(1.0, 0.9, 0.7), clamp(onSide + onTB, 0.0, 1.0) * 0.25 * uConv);
    }
  }

  col = mix(col, molten, uMolten);
  // Hai mặt cắt sáng khác nhau một chút cho thấy rõ là hai mặt.
  col *= 1.0 - 0.22 * uSide;
  gl_FragColor = vec4(lin(col) * 1.4, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

export const INTERIOR_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

/** Đám mây bụi khí xoay quanh Mặt Trời non (điểm sáng mềm, cộng màu). */
export const NEBULA_VERT = /* glsl */ `
attribute float aRadius;
attribute float aAngle;
attribute float aHeight;
attribute float aSize;
attribute vec3 aColor;
uniform float uTime;
uniform float uScale;
varying vec3 vColor;
void main() {
  float a = aAngle + uTime * 2.2 / pow(aRadius, 0.75);
  vec3 pos = vec3(cos(a) * aRadius, aHeight, sin(a) * aRadius);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_PointSize = aSize * uScale / -mv.z;
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}
`

export const NEBULA_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor * a * a * uOpacity, 1.0);
}
`

/** Ngôi sao nền. */
export const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uScale;
varying vec3 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale;
  gl_Position = projectionMatrix * mv;
}
`

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.1, d);
  gl_FragColor = vec4(vColor * a, 1.0);
}
`
