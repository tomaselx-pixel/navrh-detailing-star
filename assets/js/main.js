(()=>{var Se="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}",Fe=`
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
}`,Ue=`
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
}`,D=t=>Math.min(1,Math.max(0,t));function de(t,o,i){let l=t.createShader(o);if(t.shaderSource(l,i),t.compileShader(l),!t.getShaderParameter(l,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(l)||"shader");return l}var Be=["uRes","uLogo","uPanel","uCell","uPersp","uCrease","uGap","uShift","uOn","uGlide","uSweep","uDrops","uRoll","uBead","uZone","uDir","uInk","uTex","uBake"];function he(t){let{canvas:o,box:i,slot:l,logoImg:n}=t,e=o.getContext("webgl",{antialias:!1,alpha:!1,powerPreference:"high-performance"})||o.getContext("experimental-webgl");if(!e)throw new Error("no webgl");let m=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,m),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);function p(a){let r=e.createProgram();if(e.attachShader(r,de(e,e.VERTEX_SHADER,Se)),e.attachShader(r,de(e,e.FRAGMENT_SHADER,a)),e.bindAttribLocation(r,0,"a"),e.linkProgram(r),!e.getProgramParameter(r,e.LINK_STATUS))throw new Error("link");return r}let d=t.swirls?p(Fe):null,c=d&&e.getUniformLocation(d,"uRes"),g=d&&e.getUniformLocation(d,"uLogo"),h=p(Ue);e.useProgram(h);let s={};Be.forEach(a=>s[a]=e.getUniformLocation(h,a));function te(a){let r=e.createTexture();return e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),r}let oe=te(1),Le=te(0);e.uniform1i(s.uTex,0),e.uniform1i(s.uBake,1);let Ae=d?e.createFramebuffer():null,ae="",f=[0,0,1,1],b=document.createElement("canvas"),q=matchMedia("(pointer: coarse)").matches,De=matchMedia("(max-height: 540px) and (orientation: landscape)"),Pe=q?2:1.5,re=1,w=1,I=0,ne=0,G=0,_=!1,O=!!n,X=!0;function ke(){if(!d)return;let a=o.width+"x"+o.height+":"+f.map(r=>Math.round(r)).join(",");a!==ae&&(ae=a,e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,oe),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,o.width,o.height,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,Ae),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,oe,0),e.useProgram(d),e.uniform2f(c,o.width,o.height),e.uniform4f(g,f[0],f[1],f[2],f[3]),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.useProgram(h),e.activeTexture(e.TEXTURE0))}function Me(){if(!_||!O)return;let a=l.getBoundingClientRect(),r=Math.min(2048,Math.max(64,Math.round(a.width*w)));if(r===G)return;G=r,b.width=r,b.height=Math.round(r*a.height/Math.max(1,a.width));let u=b.getContext("2d");u.clearRect(0,0,b.width,b.height),u.drawImage(n,0,0,b.width,b.height),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,Le),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,b)}function S(){let a=i.clientWidth,r=i.clientHeight;if(!(!a||!r)){if(I===a&&Math.abs(ne-r)<90&&o.width>1){R();return}I=a,ne=r,w=Math.max(.75,Math.min(window.devicePixelRatio||1,Pe)*re),o.width=Math.round(a*w),o.height=Math.round(r*w),e.viewport(0,0,o.width,o.height),R()}}function R(){if(l){let y=o.getBoundingClientRect(),z=l.getBoundingClientRect(),fe=o.width/Math.max(1,y.width),ue=o.height/Math.max(1,y.height);f[0]=(z.left-y.left)*fe,f[1]=(y.bottom-z.bottom)*ue,f[2]=z.width*fe,f[3]=z.height*ue,Me()}else{let y=o.height*1.3;f[0]=(o.width-y)/2,f[1]=(o.height-y)/2,f[2]=y,f[3]=y}let a=o.width/o.height,r=f[3]/o.height,u=t.geometry(a,r,De.matches,q),$=(f[1]+f[3]/2-o.height/2)/o.height;e.uniform2f(s.uRes,o.width,o.height),e.uniform4f(s.uLogo,f[0],f[1],f[2],f[3]),e.uniform1f(s.uCell,u.cell),e.uniform1f(s.uPersp,u.persp),e.uniform3f(s.uPanel,u.panel[0],u.panel[1],u.panel[2]),e.uniform1f(s.uGap,u.gap),e.uniform1f(s.uCrease,u.crown),e.uniform4f(s.uBead,u.bead,u.density,0,u.fine?1:0);let B=.5-$+.03,T=u.zone||[-r*.66,-r*.46,r*.5,Math.max(r*.52,Math.min(B,r*.74))];e.uniform4f(s.uZone,T[0],T[1],T[2],T[3]);let A=Math.cos(u.tilt),ce=-Math.sin(u.tilt);e.uniform3f(s.uDir,A,ce,.5*(a*Math.abs(A)+Math.abs(ce))),e.uniform1f(s.uInk,O&&_?w:0),X=!0}let v={sweep:0,drops:0,roll:0,glide:9,sx:0,sy:0},ie=!0,L=!1,F=0,N=0,U=0,se=0,H=0,Z=0,W=0,Y=0,K=0,_e=0,x=[0,0];function j(){ke(),e.uniform1f(s.uOn,1),e.uniform1f(s.uGlide,v.glide),e.uniform1f(s.uSweep,v.sweep),e.uniform1f(s.uDrops,v.drops),e.uniform1f(s.uRoll,v.roll),e.uniform2f(s.uShift,v.sx,v.sy),e.drawArrays(e.TRIANGLES,0,3),X=!1,H++}function le(a){if(F=0,!L)return;N||(N=a,U=a);let r=Math.min(.1,(a-U)/1e3);U=a;let u=(a-N)/1e3,$=t.tick(u,r,v);if(se++,($||X||se%2===0)&&(j(),t.onFrame&&t.onFrame(H,_||!n)),W<3&&u>.4&&(Z+=r,r>x[0]?(x[1]=x[0],x[0]=r):r>x[1]&&(x[1]=r),++Y===14)){let B=(Z-x[0]-x[1])/(Y-2);Z=0,Y=0,x[0]=x[1]=0;let T=w>1.6?.028:w>1.2?.042:.068,A=w>.8&&B>T;A&&++K>1?(K=0,re*=.76,W++,I=0,S(),j()):A||(K=0,B<.021&&++_e>3&&(W=3))}F=requestAnimationFrame(le)}function V(){let a=ie&&!document.hidden;a&&!L?(L=!0,U=performance.now(),F||(F=requestAnimationFrame(le))):a||(L=!1)}if(n){let a=()=>{_=n.naturalWidth>0,G=0,R()};n.decode?n.decode().then(a,a):n.complete?a():n.addEventListener("load",a)}return S(),addEventListener("resize",()=>{let a=o.width+"x"+o.height;S(),H&&a!==o.width+"x"+o.height&&j()}),"IntersectionObserver"in window&&new IntersectionObserver(a=>{ie=a[0].isIntersecting,V()}).observe(i),document.addEventListener("visibilitychange",V),o.addEventListener("webglcontextlost",a=>{a.preventDefault(),L=!1,t.onLost&&t.onLost()}),document.fonts&&document.fonts.ready&&document.fonts.ready.then(R),V(),{state:v,coarse:q,layout:R,resize:S,still(a,r){r!=null&&(O=!r&&!!n),t.tick=()=>(Object.assign(v,{glide:9,sx:0,sy:0},a),!0),R()}}}var me=t=>t*t*(3-2*t);function pe(t){let o=t.querySelector(".sample__plate"),i=t.querySelector(".sample__canvas"),l=.5,n=-1,e=null;function m(){let c=t.getBoundingClientRect();l=D((innerHeight-c.top)/(innerHeight+c.height))}function p(c){let g=34-44*me(c),h=-26+40*c;o.style.transform="perspective(1500px) rotateX("+g.toFixed(2)+"deg) rotateY("+h.toFixed(2)+"deg) scale("+(.9+.1*me(D(c*1.6))).toFixed(3)+")"}function d(){if(!e)try{e=he({canvas:i,box:o,swirls:!1,geometry(c,g,h,s){return{cell:.2,persp:.8,panel:[5.2,1.75,.1],gap:1.6,crown:.25,tilt:.3,bead:.115,density:.3,fine:!s,zone:[-.62,-.5,.52,.6]}},tick(c,g,h){let s=n;return n<0&&(n=l),n+=(l-n)*(1-Math.exp(-g*7)),Math.abs(l-n)<4e-4&&(n=l),h.sweep=1,h.glide=9,h.drops=D((n-.14)/.2),h.roll=D((n-.46)/.34),h.sx=(n-.5)*.62,h.sy=(n-.5)*-.3,s!==n&&p(n),s!==n},onFrame(c){c===2&&t.classList.add("is-live")},onLost(){t.classList.remove("is-live")}})}catch(c){e=null,t.classList.add("is-flat")}}if(m(),p(l),addEventListener("scroll",m,{passive:!0}),addEventListener("resize",m),"IntersectionObserver"in window){let c=new IntersectionObserver(g=>{g[0].isIntersecting&&(c.disconnect(),d())},{rootMargin:"60% 0px 60% 0px"});c.observe(t)}else d();return{still(c){d(),e&&e.still(c,!0)}}}var ge=t=>Math.min(1,Math.max(0,t)),ze=t=>1-Math.pow(1-t,3);function xe(){let t=document.querySelector("[data-depth]"),o=Array.from(document.querySelectorAll("[data-drift]"));if(!t&&!o.length)return;let i=t?Array.from(t.children):[],l=!1;function n(){l=!1;let m=innerHeight;if(t){let p=t.getBoundingClientRect();if(p.top<m*1.3&&p.bottom>-m*.3){let d=ge((m-p.top)/(m*.8));i.forEach((c,g)=>{let h=ze(ge(d*1.55-Math.min(g,5)*.11));c.style.setProperty("--e",h.toFixed(3))})}}o.forEach(p=>{let d=p.getBoundingClientRect();d.top<m&&d.bottom>0&&p.style.setProperty("--y",(((m-d.top)/(m+d.height)-.5)*2).toFixed(3))})}function e(){l||(l=!0,requestAnimationFrame(n))}document.documentElement.classList.add("depth"),addEventListener("scroll",e,{passive:!0}),addEventListener("resize",e),n()}var ve=document.documentElement,E=(t,o=document)=>o.querySelector(t),Re=(t,o=document)=>Array.from(o.querySelectorAll(t)),Te=matchMedia("(prefers-reduced-motion: reduce)").matches,P=new URLSearchParams(location.search),k=E(".hero"),ye=E("[data-sample]");if(ve.classList.contains("gl")){if(k){let t=()=>{let o=document.createElement("script");o.src="./assets/js/hero.js",o.async=!0,document.body.appendChild(o)};document.readyState==="complete"?setTimeout(t,0):addEventListener("load",()=>setTimeout(t,0),{once:!0})}if(ye){let t=pe(ye);t&&P.has("still")&&P.has("plate")&&(ve.classList.add("is-still","is-plate"),t.still({sweep:parseFloat(P.get("still"))||0,drops:parseFloat(P.get("drops"))||0,roll:parseFloat(P.get("roll"))||0}))}}Te||xe();var C=E("#head"),be=E("#bar"),we=E("#kontakt"),J=!1;function ee(){J=!1;let t=window.scrollY;if(C.classList.toggle("is-solid",t>Math.max(120,(k?k.offsetHeight:0)-innerHeight*.55)),be){let o=k?t>k.offsetHeight-innerHeight*.5:t>400,i=we?we.getBoundingClientRect().top<innerHeight*.35:!1;be.classList.toggle("is-on",o&&!i)}}addEventListener("scroll",()=>{J||(J=!0,requestAnimationFrame(ee))},{passive:!0});addEventListener("resize",ee);ee();var M=E(".head__toggle"),Ee=E("#nav");function Q(t){C.classList.toggle("is-open",t),M.setAttribute("aria-expanded",String(t)),M.textContent=t?"Zav\u0159\xEDt":"Menu"}M&&Ee&&(M.addEventListener("click",()=>Q(!C.classList.contains("is-open"))),Ee.addEventListener("click",t=>{t.target.closest("a")&&Q(!1)}),addEventListener("keydown",t=>{t.key==="Escape"&&C.classList.contains("is-open")&&(Q(!1),M.focus())}));Re("[data-video]").forEach(t=>{t.addEventListener("click",o=>{if(o.metaKey||o.ctrlKey||o.shiftKey)return;o.preventDefault();let i=document.createElement("iframe");i.className="video__frame",i.src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(t.dataset.video)+"?autoplay=1&rel=0&playsinline=1",i.title="Video studia Detailing Star",i.allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen",i.allowFullscreen=!0,i.referrerPolicy="strict-origin-when-cross-origin",t.replaceWith(i),i.focus()})});if(!Te&&"IntersectionObserver"in window){let t=new IntersectionObserver(o=>{o.forEach(i=>{i.isIntersecting&&(t.unobserve(i.target),i.boundingClientRect.top>innerHeight*.6&&i.target.classList.add("rv-in"))})},{rootMargin:"0px 0px 6% 0px"});Re("[data-reveal]").forEach(o=>t.observe(o))}})();
//# sourceMappingURL=main.js.map
