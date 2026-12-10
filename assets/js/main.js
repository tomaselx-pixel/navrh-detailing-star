(()=>{var Fe="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}",qe=`
precision highp float;
uniform vec2 uRes;
uniform vec4 uLogo;

float hash(vec2 p){
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float vnoise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
             mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}

// micro-swirls: families of very fine concentric hairlines, one family per cell
float swirl(vec2 p, float px){
  vec2 id = floor(p);
  vec2 f = fract(p) - .5;
  float h = hash(id);
  float ang = h * 6.2831;
  float R = .5 + 1.3 * fract(h * 61.7);
  vec2 ctr = vec2(cos(ang), sin(ang)) * R + (vec2(fract(h * 157.3), fract(h * 389.1)) - .5) * .4;
  float t = (length(f - ctr) - R) * 34.;
  float lane = floor(t);
  float d = abs(fract(t) - .5) / 34.;
  float hl = hash(id + lane * .71);
  float on = smoothstep(7., 2., abs(lane + .5)) * step(.45, hl);
  float fade = smoothstep(.5, .1, max(abs(f.x), abs(f.y)));
  return smoothstep(px * 1.1, 0., d) * on * fade * (.25 + .75 * fract(hl * 43.7));
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 lc = (uLogo.xy + .5 * uLogo.zw - .5 * uRes) / uRes.y;
  vec2 so = (frag - .5 * uRes) / uRes.y - lc;
  float pxs = 1. / uRes.y;
  float sw = swirl(so * 4.3 + 3.1, pxs * 4.3)
           + swirl(mat2(.8, -.6, .6, .8) * so * 6.4 + vec2(11.3, 4.7), pxs * 6.4)
           + swirl(mat2(.6, .8, -.8, .6) * so * 9.1 + 1.7, pxs * 9.1) * .9
           + swirl(mat2(-.28, .96, -.96, -.28) * so * 13.3 + 5.3, pxs * 13.3) * .7;
  gl_FragColor = vec4(min(sw, 1.), vnoise(so * 2.6 + 7.), 0., 1.);
}`,Be=`
precision highp float;
uniform vec2 uRes;
uniform vec4 uLogo;
uniform vec3 uPanel;
uniform float uCell;
uniform float uPersp;
uniform float uCrease;
uniform float uGap;
uniform vec2 uShift;
uniform float uOn;
uniform float uGlide;
uniform float uSweep;
uniform float uDrops;
uniform float uRoll;
uniform vec4 uBead;
uniform vec4 uZone;
uniform vec3 uDir;
uniform float uInk;
uniform sampler2D uTex;
uniform sampler2D uBake;

float hash(vec2 p){
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

// distance to the nearest edge of a flat-top hexagon grid (cell height 1)
float hexEdge(vec2 p){
  const vec2 s = vec2(1.7320508, 1.);
  vec2 a = mod(p, s) - .5 * s;
  vec2 b = mod(p - .5 * s, s) - .5 * s;
  vec2 g = abs(dot(a, a) < dot(b, b) ? a : b);
  return .5 - max(dot(g, vec2(.8660254, .5)), g.y);
}

// light of the ceiling as mirrored at a surface point (same mapping as below, without the extras)
float lamp(vec2 q, float bulge, float pxs){
  float den = max(1. - uPersp * q.y, .25);
  vec2 c = q / den * (1. + uCrease * bulge) / uCell;
  c.y -= uPanel.z;
  float px = pxs / (uCell * den);
  float per = 2. * uPanel.x + uGap;
  float cx = mod(c.x + .5 * per, per) - .5 * per;
  float box = max(abs(cx) - uPanel.x, abs(c.y) - uPanel.y);
  float e = box < 0. ? min(hexEdge(vec2(cx, c.y)), -box) : box;
  float w = max(.0085, px * .8);
  float ex = max(e - w, 0.);
  return smoothstep(w + px, w - px * .4, e) + exp(-ex * 34.) * .34 + exp(-ex * 8.) * .06
       + smoothstep(.9, -1.2, box) * .03;
}

// one layer of water beads on the surface plane. Beads live in lanes that run towards the viewer;
// each lane lets go at its own moment, so the beads roll off one after another.
// returns local position / radius in xy and the radius in z (z < 0: nothing here)
vec3 bead(vec2 u, float cell, float seed, float share){
  vec2 g = u / cell + seed;
  float ix = floor(g.x);
  float hx = hash(vec2(ix, seed * 3.1));
  float dl = hx * .52;
  float go = clamp((uRoll - dl) / (1. - dl), 0., 1.);
  float gy = g.y + go * go * (1.7 + .5 * fract(hx * 17.3)) / cell;
  vec2 id = vec2(ix, floor(gy));
  float h = hash(id + seed * 7.3);
  float R = .15 + .25 * fract(h * 31.7);
  vec2 ctr = (vec2(fract(h * 57.3), fract(h * 113.1)) - .5) * (1. - 2.5 * R);
  // where the bead rests decides whether it exists: none over the copy, none above the frame
  float ry = (id.y + .5 + ctr.y - seed) * cell;
  float oy = ry / (1. + uPersp * ry);
  float zone = smoothstep(uZone.x, uZone.y, oy) * (1. - smoothstep(uZone.z, uZone.w, oy));
  float there = step(fract(h * 91.7), uBead.y * share * zone);
  float born = clamp((uDrops * 1.05 - fract(h * 211.3) * .62) / .38, 0., 1.);
  R *= there * born * (2. - born);
  if (R < .01) return vec3(0., 0., -1.);
  vec2 d = (vec2(fract(g.x), fract(gy)) - .5 - ctr) / R;
  return vec3(d, dot(d, d) < 1.7 ? R * cell : -1.);
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 p = (frag - .5 * uRes) / uRes.y;
  vec2 lc = (uLogo.xy + .5 * uLogo.zw - .5 * uRes) / uRes.y;
  vec2 o = p - lc;
  float bulge = dot(o, o);
  float pxs = 1. / uRes.y;

  // ceiling reflected in the surface: perspective and the crown of the panel
  vec2 q = o + uShift;
  float den = max(1. - uPersp * q.y, .25);
  vec2 c = q / den * (1. + uCrease * bulge) / uCell;
  c.y -= uPanel.z;
  float px = pxs / (uCell * den);
  float per = 2. * uPanel.x + uGap;
  float cx = mod(c.x + .5 * per, per) - .5 * per;
  float box = max(abs(cx) - uPanel.x, abs(c.y) - uPanel.y);
  float e = box < 0. ? min(hexEdge(vec2(cx, c.y)), -box) : box;

  float w = max(.0085, px * .8);
  float line = smoothstep(w + px, w - px * .4, e);
  float ex = max(e - w, 0.);
  float glow = exp(-ex * 34.) * .34 + exp(-ex * 8.) * .06;
  float soft = exp(-e * e * 70.) * .62 + exp(-e * e * 13.) * .38;
  float haze = exp(-e * e * 60.) * .58 + exp(-e * e * 9.) * .42;
  float field = smoothstep(.9, -1.2, box);
  float depth = mix(1., .62, smoothstep(-.05, .45, q.y));
  depth *= 1. - .6 * smoothstep(.3, 1.05, length(o * vec2(.6, .9)));

  vec3 led = vec3(.93, .965, 1.);
  vec3 warm = vec3(1., .95, .87);

  // soft light that glides over the surface
  float gs = dot(o, vec2(.9524, .3048)) - uGlide;
  float glide = exp(-gs * gs * 12.) * uOn;
  float streak = exp(-gs * gs * 150.) * uOn;

  // mirror finish
  float sky = smoothstep(-.3, .7, p.y);
  vec3 pol = vec3(.006, .007, .009) + vec3(.014, .016, .021) * sky * sky;
  pol += led * (line + glow + field * .022) * depth * uOn;
  pol += led * glide * .02;

  // the polishing front: everything behind it is already a mirror
  float pos = mix(-uDir.z - .09, uDir.z + .16, uSweep);
  float s = dot(p, uDir.xy) + .06 * bulge - pos;
  float m = smoothstep(.007, -.007, s);
  float as = abs(s);
  float ahead = step(0., s);

  // hazy clearcoat: a dim, diffused reflection under a thin veil; micro-swirls appear
  // only where light falls on them
  vec2 baked = texture2D(uBake, (frag + uShift * .25 * uRes.y) / uRes).rg;
  float cloud = .7 + .6 * baked.g;
  float lh = uLogo.w / uRes.y;
  float calm = smoothstep(-lh * 1.15, -lh * .5, o.y);
  float near = exp(-as * 9.) * ahead;
  float lit = (haze * .85 + field * .1) * depth + glide * .55 * calm + near * .5 * calm * field;
  float vis = lit * (.1 + .9 * calm) * uOn;
  float sw = baked.r;
  vec3 un = vec3(.013, .0145, .018) + vec3(.012, .013, .016) * field * cloud * uOn;
  un += led * (haze * .2 * cloud + field * .012) * depth * uOn;
  un += led * (glide * .035 * calm + near * .03 * field);
  un += led * sw * .36 * vis;

  // logo: gold leaf under the clearcoat
  vec2 luv = (frag - uLogo.xy) / uLogo.zw;
  float a = 0.;
  float hi = 0.;
  float lo = 0.;
  float halo = 0.;
  if (uInk > .5 && luv.x > -.03 && luv.x < 1.03 && luv.y > -.03 && luv.y < 1.03) {
    vec2 t = vec2(luv.x, 1. - luv.y);
    vec2 d1 = vec2(uInk) / uLogo.zw;
    a = texture2D(uTex, t).a;
    hi = a - texture2D(uTex, t - d1 * 1.3).a;
    lo = a - texture2D(uTex, t + d1 * 1.3).a;
    vec2 d4 = d1 * 4.5;
    halo = max(max(texture2D(uTex, t + d4).a, texture2D(uTex, t - d4).a),
               max(texture2D(uTex, t + vec2(d4.x, -d4.y)).a, texture2D(uTex, t + vec2(-d4.x, d4.y)).a));
    halo = max(halo, a);
  }
  float clear = 1. - .9 * halo;
  pol -= led * (line + glow) * depth * uOn * (1. - clear);

  vec3 gold = vec3(.843, .71, .427);
  float sheen = .5 + .5 * sin(luv.y * 3.1 + luv.x * 1.5 - .5);
  vec3 metal = gold * (.5 + .44 * sheen) + vec3(1., .95, .82) * pow(sheen, 7.) * .13;
  metal += vec3(1., .94, .8) * max(hi, 0.) * .3 - vec3(.3, .26, .18) * max(lo, 0.);
  metal += vec3(1., .94, .8) * (glide * .16 + streak * .5);
  vec3 gPol = metal + vec3(1., .95, .84) * (soft * .16 + line * .04 + field * .03) * depth * uOn;
  vec3 gUn = metal * (.84 + .06 * cloud) + led * (haze * .05 + sw * vis * .12);

  vec3 colP = mix(pol, gPol, a);
  vec3 colU = mix(un, gUn, a);

  vec3 col = mix(colU, colP, m);

  // water on the fresh coating: beads refract the mirrored ceiling, catch a sharp highlight,
  // darken the paint where they touch it, and later roll off towards the viewer
  // (skipped wherever no bead can be: above their band, and below it until they start to roll)
  if (uDrops > 0. && uRoll < 1. && m > .5 && o.y < uZone.w + uBead.x && (uRoll > 0. || o.y > uZone.x - uBead.x)) {
    vec2 ub = o / max(1. - uPersp * o.y, .25);
    vec3 b = bead(ub, uBead.x, 1.37, 1.);
    if (b.z < 0.) b = bead(ub, uBead.x * .5, 5.91, .62);
    if (b.z < 0. && uBead.w > .5) b = bead(ub, uBead.x * .3, 9.23, .3);
    if (b.z > 0.) {
      float r = length(b.xy);
      float aa = 1.6 * pxs / b.z;
      float seen = .22 + .78 * calm;
      float body = smoothstep(1., 1. - aa, r);
      // contact shadow, a touch towards the viewer
      float sh = smoothstep(1.28, .9, length(b.xy + vec2(0., .16)));
      col *= 1. - .55 * sh * (1. - body) * seen;
      if (r < 1.) {
        vec2 nd = b.xy;
        float rr = r * r;
        // the dome works as a lens on what lies under it\u2026
        vec2 lens = nd * b.z * (.42 + .5 * rr);
        vec3 under = led * lamp(q - lens, bulge, pxs) * depth * 1.15;
        if (uInk > .5) {
          vec2 lu = (frag - lens * uRes.y - uLogo.xy) / uLogo.zw;
          if (lu.x > 0. && lu.x < 1. && lu.y > 0. && lu.y < 1.) {
            under = mix(under, gold * (.62 + .36 * sheen), texture2D(uTex, vec2(lu.x, 1. - lu.y)).a);
          }
        }
        under *= 1. - .78 * smoothstep(.55, 1., r);
        vec3 bc = vec3(.006, .008, .011) + under;
        // the skin of the dome carries a soft image of the lit ceiling on the side facing it\u2026
        float up = clamp(nd.y * .9 - nd.x * .35 + .15, 0., 1.);
        bc += led * up * up * (1. - rr) * (.025 + .07 * field);
        // \u2026light gathers into a crescent on the far side, and there is one sharp highlight
        float far = clamp(-nd.y / max(r, .001), 0., 1.);
        bc += led * smoothstep(.62, .93, r) * smoothstep(1., .955, r) * far * far * (.16 + .62 * field);
        bc += led * smoothstep(.84, .95, r) * smoothstep(1., .96, r) * up * (.1 + .3 * field);
        vec2 hv = (nd - vec2(-.2, .46)) * vec2(1., 1.7);
        float hl = dot(hv, hv);
        bc += vec3(1.) * (smoothstep(.058, .026, hl) * 1.1 + exp(-hl * 9.) * .1) * (.7 + .3 * field);
        col = mix(col, bc, body * seen);
      }
    }
  }

  // the polishing light: one soft, slightly warm bar crossing the surface
  float bar = exp(-s * s * 160000.) * .72 + exp(-as * 110.) * .25
            + exp(-as * mix(26., 15., ahead)) * .075 + exp(-as * 5.5) * .018;
  col += mix(warm, vec3(1., .93, .8), a * .6) * bar * (1. + a * .5);

  col *= 1. - .34 * smoothstep(.4, 1.15, length(p * vec2(.72, 1.)));
  col += (hash(frag) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`,b=t=>Math.min(1,Math.max(0,t));function ge(t,o,l){let s=t.createShader(o);if(t.shaderSource(s,l),t.compileShader(s),!t.getShaderParameter(s,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(s)||"shader");return s}var Ue=["uRes","uLogo","uPanel","uCell","uPersp","uCrease","uGap","uShift","uOn","uGlide","uSweep","uDrops","uRoll","uBead","uZone","uDir","uInk","uTex","uBake"];function H(t){let{canvas:o,box:l,slot:s,logoImg:n}=t,e=o.getContext("webgl",{antialias:!1,alpha:!1,powerPreference:"high-performance"})||o.getContext("experimental-webgl");if(!e)throw new Error("no webgl");let m=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,m),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);function g(r){let i=e.createProgram();if(e.attachShader(i,ge(e,e.VERTEX_SHADER,Fe)),e.attachShader(i,ge(e,e.FRAGMENT_SHADER,r)),e.bindAttribLocation(i,0,"a"),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))throw new Error("link");return i}let f=t.swirls?g(qe):null,c=f&&e.getUniformLocation(f,"uRes"),v=f&&e.getUniformLocation(f,"uLogo"),h=g(Be);e.useProgram(h);let a={};Ue.forEach(r=>a[r]=e.getUniformLocation(h,r));function y(r){let i=e.createTexture();return e.activeTexture(e.TEXTURE0+r),e.bindTexture(e.TEXTURE_2D,i),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),i}let p=y(1),_=y(0);e.uniform1i(a.uTex,0),e.uniform1i(a.uBake,1);let x=f?e.createFramebuffer():null,U="",u=[0,0,1,1],T=document.createElement("canvas"),Z=matchMedia("(pointer: coarse)").matches,_e=matchMedia("(max-height: 540px) and (orientation: landscape)"),De=Z?2:1.5,se=1,L=1,W=0,ce=0,Y=0,z=!1,K=!!n,V=!0;function Pe(){if(!f)return;let r=o.width+"x"+o.height+":"+u.map(i=>Math.round(i)).join(",");r!==U&&(U=r,e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,p),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,o.width,o.height,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,x),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,p,0),e.useProgram(f),e.uniform2f(c,o.width,o.height),e.uniform4f(v,u[0],u[1],u[2],u[3]),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.useProgram(h),e.activeTexture(e.TEXTURE0))}function Se(){if(!z||!K)return;let r=s.getBoundingClientRect(),i=Math.min(2048,Math.max(64,Math.round(r.width*L)));if(i===Y)return;Y=i,T.width=i,T.height=Math.round(i*r.height/Math.max(1,r.width));let d=T.getContext("2d");d.clearRect(0,0,T.width,T.height),d.drawImage(n,0,0,T.width,T.height),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,_),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,T)}function C(){let r=l.clientWidth,i=l.clientHeight;if(!(!r||!i)){if(W===r&&Math.abs(ce-i)<90&&o.width>1){D();return}W=r,ce=i,L=Math.max(.75,Math.min(window.devicePixelRatio||1,De)*se),o.width=Math.round(r*L),o.height=Math.round(i*L),e.viewport(0,0,o.width,o.height),D()}}function D(){if(s){let R=o.getBoundingClientRect(),X=s.getBoundingClientRect(),me=o.width/Math.max(1,R.width),pe=o.height/Math.max(1,R.height);u[0]=(X.left-R.left)*me,u[1]=(R.bottom-X.bottom)*pe,u[2]=X.width*me,u[3]=X.height*pe,Se()}else{let R=o.height*1.3;u[0]=(o.width-R)/2,u[1]=(o.height-R)/2,u[2]=R,u[3]=R}let r=o.width/o.height,i=u[3]/o.height,d=t.geometry(r,i,_e.matches,Z),re=(u[1]+u[3]/2-o.height/2)/o.height;e.uniform2f(a.uRes,o.width,o.height),e.uniform4f(a.uLogo,u[0],u[1],u[2],u[3]),e.uniform1f(a.uCell,d.cell),e.uniform1f(a.uPersp,d.persp),e.uniform3f(a.uPanel,d.panel[0],d.panel[1],d.panel[2]),e.uniform1f(a.uGap,d.gap),e.uniform1f(a.uCrease,d.crown),e.uniform4f(a.uBead,d.bead,d.density,0,d.fine?1:0);let O=.5-re+.03,P=d.zone||[-i*.66,-i*.46,i*.5,Math.max(i*.52,Math.min(O,i*.74))];e.uniform4f(a.uZone,P[0],P[1],P[2],P[3]);let F=Math.cos(d.tilt),he=-Math.sin(d.tilt);e.uniform3f(a.uDir,F,he,.5*(r*Math.abs(F)+Math.abs(he))),e.uniform1f(a.uInk,K&&z?L:0),V=!0}let E={sweep:0,drops:0,roll:0,glide:9,sx:0,sy:0},fe=!0,k=!1,I=0,$=0,G=0,ue=0,j=0,Q=0,J=0,ee=0,te=0,ke=0,w=[0,0];function oe(){Pe(),e.uniform1f(a.uOn,1),e.uniform1f(a.uGlide,E.glide),e.uniform1f(a.uSweep,E.sweep),e.uniform1f(a.uDrops,E.drops),e.uniform1f(a.uRoll,E.roll),e.uniform2f(a.uShift,E.sx,E.sy),e.drawArrays(e.TRIANGLES,0,3),V=!1,j++}function de(r){if(I=0,!k)return;$||($=r,G=r);let i=Math.min(.1,(r-G)/1e3);G=r;let d=(r-$)/1e3,re=t.tick(d,i,E);if(ue++,(re||V||ue%2===0)&&(oe(),t.onFrame&&t.onFrame(j,z||!n)),J<3&&d>.4&&(Q+=i,i>w[0]?(w[1]=w[0],w[0]=i):i>w[1]&&(w[1]=i),++ee===14)){let O=(Q-w[0]-w[1])/(ee-2);Q=0,ee=0,w[0]=w[1]=0;let P=L>1.6?.028:L>1.2?.042:.068,F=L>.8&&O>P;F&&++te>1?(te=0,se*=.76,J++,W=0,C(),oe()):F||(te=0,O<.021&&++ke>3&&(J=3))}I=requestAnimationFrame(de)}function ae(){let r=fe&&!document.hidden;r&&!k?(k=!0,G=performance.now(),I||(I=requestAnimationFrame(de))):r||(k=!1)}if(n){let r=()=>{z=n.naturalWidth>0,Y=0,D()};n.decode?n.decode().then(r,r):n.complete?r():n.addEventListener("load",r)}return C(),addEventListener("resize",()=>{let r=o.width+"x"+o.height;C(),j&&r!==o.width+"x"+o.height&&oe()}),"IntersectionObserver"in window&&new IntersectionObserver(r=>{fe=r[0].isIntersecting,ae()}).observe(l),document.addEventListener("visibilitychange",ae),o.addEventListener("webglcontextlost",r=>{r.preventDefault(),k=!1,t.onLost&&t.onLost()}),document.fonts&&document.fonts.ready&&document.fonts.ready.then(D),ae(),{state:E,coarse:Z,layout:D,resize:C,still(r,i){i!=null&&(K=!i&&!!n),t.tick=()=>(Object.assign(E,{glide:9,sx:0,sy:0},r),!0),D()}}}function xe(t){let o=t.querySelector(".hero__pin"),l=t.querySelector(".hero__logo"),s=0,n=0,e=0,m=0,g=0,f=0,c=!1;function v(){let a=t.getBoundingClientRect(),y=Math.max(1,a.height-o.clientHeight);s=b(-a.top/y),t.classList.toggle("is-moving",s>.012)}let h=H({canvas:t.querySelector(".hero__canvas"),box:o,slot:l,logoImg:l.querySelector("img"),swirls:!0,geometry(a,y,p,_){let x=a<.8;return{cell:y*(x?.3:.27),persp:x?.7:.85,panel:[p?2.6:x?4.33:5.2,x?2:1.75,x?.1:.2],gap:p?400:1.6,crown:x?.5:.3,tilt:x?.5:.3,bead:y*(x?.19:.195),density:x?.25:.28,fine:!_}},tick(a,y,p){let _=n;n+=(s-n)*(1-Math.exp(-y*6.5)),Math.abs(s-n)<4e-4&&(n=s),e+=(g-e)*(1-Math.exp(-y*3)),m+=(f-m)*(1-Math.exp(-y*3));let x=b(n/.47);p.sweep=x*x*(3-2*x)*.6+x*.4,p.drops=b((n-.49)/.17),p.roll=b((n-.7)/.28),_!==n&&(t.style.setProperty("--p",p.sweep.toFixed(3)),t.classList.toggle("is-done",p.sweep>.6),t.classList.toggle("is-wet",p.drops>.04));let U=a<4?(a-.25)/2.7:((a-4)%11-7.6)/3.2;return p.glide=p.sweep<.02||a<4?-1.1+b(U)*3:9,p.sx=e*.035+Math.sin(a*.21)*.006*Math.min(1,a/3),p.sy=m*.02+(Math.cos(a*.17)-1)*.005,_!==n||a<4.2||Math.abs(g-e)>5e-4||p.glide<2},onFrame(a,y){!c&&y&&a>2&&(c=!0,t.classList.add("is-live"))},onLost(){document.documentElement.classList.remove("gl")}});return v(),n=s,addEventListener("scroll",v,{passive:!0}),addEventListener("resize",v),h.coarse||addEventListener("pointermove",a=>{g=a.clientX/innerWidth-.5,f=a.clientY/innerHeight-.5},{passive:!0}),h}var ve=t=>t*t*(3-2*t);function ye(t){let o=t.querySelector(".sample__plate"),l=t.querySelector(".sample__canvas"),s=.5,n=-1,e=null;function m(){let c=t.getBoundingClientRect();s=b((innerHeight-c.top)/(innerHeight+c.height))}function g(c){let v=34-44*ve(c),h=-26+40*c;o.style.transform="perspective(1500px) rotateX("+v.toFixed(2)+"deg) rotateY("+h.toFixed(2)+"deg) scale("+(.9+.1*ve(b(c*1.6))).toFixed(3)+")"}function f(){if(!e)try{e=H({canvas:l,box:o,swirls:!1,geometry(c,v,h,a){return{cell:.2,persp:.8,panel:[5.2,1.75,.1],gap:1.6,crown:.25,tilt:.3,bead:.115,density:.3,fine:!a,zone:[-.62,-.5,.52,.6]}},tick(c,v,h){let a=n;return n<0&&(n=s),n+=(s-n)*(1-Math.exp(-v*7)),Math.abs(s-n)<4e-4&&(n=s),h.sweep=1,h.glide=9,h.drops=b((n-.14)/.2),h.roll=b((n-.46)/.34),h.sx=(n-.5)*.62,h.sy=(n-.5)*-.3,a!==n&&g(n),a!==n},onFrame(c){c===2&&t.classList.add("is-live")},onLost(){t.classList.remove("is-live")}})}catch(c){e=null,t.classList.add("is-flat")}}if(m(),g(s),addEventListener("scroll",m,{passive:!0}),addEventListener("resize",m),"IntersectionObserver"in window){let c=new IntersectionObserver(v=>{v[0].isIntersecting&&(c.disconnect(),f())},{rootMargin:"60% 0px 60% 0px"});c.observe(t)}else f();return{still(c){f(),e&&e.still(c,!0)}}}var be=t=>Math.min(1,Math.max(0,t)),ze=t=>1-Math.pow(1-t,3);function we(){let t=document.querySelector("[data-depth]"),o=Array.from(document.querySelectorAll("[data-drift]"));if(!t&&!o.length)return;let l=t?Array.from(t.children):[],s=!1;function n(){s=!1;let m=innerHeight;if(t){let g=t.getBoundingClientRect();if(g.top<m*1.3&&g.bottom>-m*.3){let f=be((m-g.top)/(m*.8));l.forEach((c,v)=>{let h=ze(be(f*1.55-Math.min(v,5)*.11));c.style.setProperty("--e",h.toFixed(3))})}}o.forEach(g=>{let f=g.getBoundingClientRect();f.top<m&&f.bottom>0&&g.style.setProperty("--y",(((m-f.top)/(m+f.height)-.5)*2).toFixed(3))})}function e(){s||(s=!0,requestAnimationFrame(n))}document.documentElement.classList.add("depth"),addEventListener("scroll",e,{passive:!0}),addEventListener("resize",e),n()}var q=document.documentElement,A=(t,o=document)=>o.querySelector(t),Me=(t,o=document)=>Array.from(o.querySelectorAll(t)),Ae=matchMedia("(prefers-reduced-motion: reduce)").matches,M=new URLSearchParams(location.search),S=A(".hero"),Ee=A("[data-sample]");if(q.classList.contains("gl")){let t=null,o=null;try{S&&(t=xe(S))}catch(l){q.classList.remove("gl")}if(t&&Ee&&(o=ye(Ee)),t&&M.has("still")){let l={sweep:parseFloat(M.get("still"))||0,drops:parseFloat(M.get("drops"))||0,roll:parseFloat(M.get("roll"))||0};q.classList.add("is-still"),M.has("plate")?(q.classList.add("is-plate"),o&&o.still(l)):(M.has("logo")&&q.classList.add("is-inked"),t.still(l,!M.has("logo")))}}Ae||we();var N=A("#head"),Re=A("#bar"),Te=A("#kontakt"),ie=!1;function le(){ie=!1;let t=window.scrollY;if(N.classList.toggle("is-solid",t>Math.max(120,(S?S.offsetHeight:0)-innerHeight*.55)),Re){let o=S?t>S.offsetHeight-innerHeight*.5:t>400,l=Te?Te.getBoundingClientRect().top<innerHeight*.35:!1;Re.classList.toggle("is-on",o&&!l)}}addEventListener("scroll",()=>{ie||(ie=!0,requestAnimationFrame(le))},{passive:!0});addEventListener("resize",le);le();var B=A(".head__toggle"),Le=A("#nav");function ne(t){N.classList.toggle("is-open",t),B.setAttribute("aria-expanded",String(t)),B.textContent=t?"Zav\u0159\xEDt":"Menu"}B&&Le&&(B.addEventListener("click",()=>ne(!N.classList.contains("is-open"))),Le.addEventListener("click",t=>{t.target.closest("a")&&ne(!1)}),addEventListener("keydown",t=>{t.key==="Escape"&&N.classList.contains("is-open")&&(ne(!1),B.focus())}));Me("[data-video]").forEach(t=>{t.addEventListener("click",o=>{if(o.metaKey||o.ctrlKey||o.shiftKey)return;o.preventDefault();let l=document.createElement("iframe");l.className="video__frame",l.src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(t.dataset.video)+"?autoplay=1&rel=0&playsinline=1",l.title="Video studia Detailing Star",l.allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen",l.allowFullscreen=!0,l.referrerPolicy="strict-origin-when-cross-origin",t.replaceWith(l),l.focus()})});if(!Ae&&"IntersectionObserver"in window){let t=new IntersectionObserver(o=>{o.forEach(l=>{l.isIntersecting&&(t.unobserve(l.target),l.boundingClientRect.top>innerHeight*.6&&l.target.classList.add("rv-in"))})},{rootMargin:"0px 0px 6% 0px"});Me("[data-reveal]").forEach(o=>t.observe(o))}})();
