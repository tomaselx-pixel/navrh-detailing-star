(()=>{var Ce="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}",Ue=`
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
}`,ze=`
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
}`,q=t=>Math.min(1,Math.max(0,t));function ye(t,o,s){let n=t.createShader(o);if(t.shaderSource(n,s),t.compileShader(n),!t.getShaderParameter(n,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(n)||"shader");return n}var Ie=["uRes","uLogo","uPanel","uCell","uPersp","uCrease","uGap","uShift","uOn","uGlide","uSweep","uDrops","uRoll","uBead","uZone","uDir","uInk","uTex","uBake"];function we(t){let{canvas:o,box:s,slot:n,logoImg:i}=t,e=o.getContext("webgl",{antialias:!1,alpha:!1,powerPreference:"high-performance"})||o.getContext("experimental-webgl");if(!e)throw new Error("no webgl");let h=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,h),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);function p(a){let r=e.createProgram();if(e.attachShader(r,ye(e,e.VERTEX_SHADER,Ce)),e.attachShader(r,ye(e,e.FRAGMENT_SHADER,a)),e.bindAttribLocation(r,0,"a"),e.linkProgram(r),!e.getProgramParameter(r,e.LINK_STATUS))throw new Error("link");return r}let f=t.swirls?p(Ue):null,u=f&&e.getUniformLocation(f,"uRes"),g=f&&e.getUniformLocation(f,"uLogo"),m=p(ze);e.useProgram(m);let l={};Ie.forEach(a=>l[a]=e.getUniformLocation(m,a));function S(a){let r=e.createTexture();return e.activeTexture(e.TEXTURE0+a),e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),r}let T=S(1),w=S(0);e.uniform1i(l.uTex,0),e.uniform1i(l.uBake,1);let k=f?e.createFramebuffer():null,A="",c=[0,0,1,1],x=document.createElement("canvas"),_=matchMedia("(pointer: coarse)").matches,M=matchMedia("(max-height: 540px) and (orientation: landscape)"),Z=_?2:1.5,fe=1,L=1,Y=0,de=0,K=0,z=!1,V=!!i,j=!0;function Fe(){if(!f)return;let a=o.width+"x"+o.height+":"+c.map(r=>Math.round(r)).join(",");a!==A&&(A=a,e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,T),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,o.width,o.height,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,k),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,T,0),e.useProgram(f),e.uniform2f(u,o.width,o.height),e.uniform4f(g,c[0],c[1],c[2],c[3]),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.useProgram(m),e.activeTexture(e.TEXTURE0))}function Be(){if(!z||!V)return;let a=n.getBoundingClientRect(),r=Math.min(2048,Math.max(64,Math.round(a.width*L)));if(r===K)return;K=r,x.width=r,x.height=Math.round(r*a.height/Math.max(1,a.width));let d=x.getContext("2d");d.clearRect(0,0,x.width,x.height),d.drawImage(i,0,0,x.width,x.height),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,w),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,x)}function I(){let a=s.clientWidth,r=s.clientHeight;if(!(!a||!r)){if(Y===a&&Math.abs(de-r)<90&&o.width>1){P();return}Y=a,de=r,L=Math.max(.75,Math.min(window.devicePixelRatio||1,Z)*fe),o.width=Math.round(a*L),o.height=Math.round(r*L),e.viewport(0,0,o.width,o.height),P()}}function P(){if(n){let E=o.getBoundingClientRect(),H=n.getBoundingClientRect(),xe=o.width/Math.max(1,E.width),ve=o.height/Math.max(1,E.height);c[0]=(H.left-E.left)*xe,c[1]=(E.bottom-H.bottom)*ve,c[2]=H.width*xe,c[3]=H.height*ve,Be()}else{let E=o.height*1.3;c[0]=(o.width-E)/2,c[1]=(o.height-E)/2,c[2]=E,c[3]=E}let a=o.width/o.height,r=c[3]/o.height,d=t.geometry(a,r,M.matches,_),re=(c[1]+c[3]/2-o.height/2)/o.height;e.uniform2f(l.uRes,o.width,o.height),e.uniform4f(l.uLogo,c[0],c[1],c[2],c[3]),e.uniform1f(l.uCell,d.cell),e.uniform1f(l.uPersp,d.persp),e.uniform3f(l.uPanel,d.panel[0],d.panel[1],d.panel[2]),e.uniform1f(l.uGap,d.gap),e.uniform1f(l.uCrease,d.crown),e.uniform4f(l.uBead,d.bead,d.density,0,d.fine?1:0);let X=.5-re+.03,D=d.zone||[-r*.66,-r*.46,r*.5,Math.max(r*.52,Math.min(X,r*.74))];e.uniform4f(l.uZone,D[0],D[1],D[2],D[3]);let B=Math.cos(d.tilt),ge=-Math.sin(d.tilt);e.uniform3f(l.uDir,B,ge,.5*(a*Math.abs(B)+Math.abs(ge))),e.uniform1f(l.uInk,V&&z?L:0),j=!0}let b={sweep:0,drops:0,roll:0,glide:9,sx:0,sy:0},he=!0,F=!1,G=0,$=0,O=0,me=0,Q=0,J=0,ee=0,te=0,oe=0,qe=0,y=[0,0];function ae(){Fe(),e.uniform1f(l.uOn,1),e.uniform1f(l.uGlide,b.glide),e.uniform1f(l.uSweep,b.sweep),e.uniform1f(l.uDrops,b.drops),e.uniform1f(l.uRoll,b.roll),e.uniform2f(l.uShift,b.sx,b.sy),e.drawArrays(e.TRIANGLES,0,3),j=!1,Q++}function pe(a){if(G=0,!F)return;$||($=a,O=a);let r=Math.min(.1,(a-O)/1e3);O=a;let d=(a-$)/1e3,re=t.tick(d,r,b);if(me++,(re||j||me%2===0)&&(ae(),t.onFrame&&t.onFrame(Q,z||!i)),ee<3&&d>.4&&(J+=r,r>y[0]?(y[1]=y[0],y[0]=r):r>y[1]&&(y[1]=r),++te===14)){let X=(J-y[0]-y[1])/(te-2);J=0,te=0,y[0]=y[1]=0;let D=L>1.6?.028:L>1.2?.042:.068,B=L>.8&&X>D;B&&++oe>1?(oe=0,fe*=.76,ee++,Y=0,I(),ae()):B||(oe=0,X<.021&&++qe>3&&(ee=3))}G=requestAnimationFrame(pe)}function ne(){let a=he&&!document.hidden;a&&!F?(F=!0,O=performance.now(),G||(G=requestAnimationFrame(pe))):a||(F=!1)}if(i){let a=()=>{z=i.naturalWidth>0,K=0,P()};i.decode?i.decode().then(a,a):i.complete?a():i.addEventListener("load",a)}return I(),addEventListener("resize",()=>{let a=o.width+"x"+o.height;I(),Q&&a!==o.width+"x"+o.height&&ae()}),"IntersectionObserver"in window&&new IntersectionObserver(a=>{he=a[0].isIntersecting,ne()}).observe(s),document.addEventListener("visibilitychange",ne),o.addEventListener("webglcontextlost",a=>{a.preventDefault(),F=!1,t.onLost&&t.onLost()}),document.fonts&&document.fonts.ready&&document.fonts.ready.then(P),ne(),{state:b,coarse:_,layout:P,resize:I,still(a,r){r!=null&&(V=!r&&!!i),t.tick=()=>(Object.assign(b,{glide:9,sx:0,sy:0},a),!0),P()}}}var be=t=>t*t*(3-2*t);function Ee(t){let o=t.querySelector(".sample__plate"),s=t.querySelector(".sample__canvas"),n=.5,i=-1,e=null;function h(){let u=t.getBoundingClientRect();n=q((innerHeight-u.top)/(innerHeight+u.height))}function p(u){let g=34-44*be(u),m=-26+40*u;o.style.transform="perspective(1500px) rotateX("+g.toFixed(2)+"deg) rotateY("+m.toFixed(2)+"deg) scale("+(.9+.1*be(q(u*1.6))).toFixed(3)+")"}function f(){if(!e)try{e=we({canvas:s,box:o,swirls:!1,geometry(u,g,m,l){return{cell:.2,persp:.8,panel:[5.2,1.75,.1],gap:1.6,crown:.25,tilt:.3,bead:.115,density:.3,fine:!l,zone:[-.62,-.5,.52,.6]}},tick(u,g,m){let l=i;return i<0&&(i=n),i+=(n-i)*(1-Math.exp(-g*7)),Math.abs(n-i)<4e-4&&(i=n),m.sweep=1,m.glide=9,m.drops=q((i-.14)/.2),m.roll=q((i-.46)/.34),m.sx=(i-.5)*.62,m.sy=(i-.5)*-.3,l!==i&&p(i),l!==i},onFrame(u){u===2&&t.classList.add("is-live")},onLost(){t.classList.remove("is-live")}})}catch(u){e=null,t.classList.add("is-flat")}}if(h(),p(n),addEventListener("scroll",h,{passive:!0}),addEventListener("resize",h),"IntersectionObserver"in window){let u=new IntersectionObserver(g=>{g[0].isIntersecting&&(u.disconnect(),f())},{rootMargin:"60% 0px 60% 0px"});u.observe(t)}else f();return{still(u){f(),e&&e.still(u,!0)}}}var Re=t=>Math.min(1,Math.max(0,t)),Ge=t=>1-Math.pow(1-t,3);function Le(){let t=document.querySelector("[data-depth]"),o=Array.from(document.querySelectorAll("[data-drift]"));if(!t&&!o.length)return;let s=t?Array.from(t.children):[],n=!1;function i(){n=!1;let h=innerHeight;if(t){let p=t.getBoundingClientRect();if(p.top<h*1.3&&p.bottom>-h*.3){let f=Re((h-p.top)/(h*.8));s.forEach((u,g)=>{let m=Ge(Re(f*1.55-Math.min(g,5)*.11));u.style.setProperty("--e",m.toFixed(3))})}}o.forEach(p=>{let f=p.getBoundingClientRect();f.top<h&&f.bottom>0&&p.style.setProperty("--y",(((h-f.top)/(h+f.height)-.5)*2).toFixed(3))})}function e(){n||(n=!0,requestAnimationFrame(i))}document.documentElement.classList.add("depth"),addEventListener("scroll",e,{passive:!0}),addEventListener("resize",e),i()}var Te=t=>Math.min(1,Math.max(0,t));function Me(){let t=document.querySelector(".work"),o=t&&t.querySelector(".work__rail");if(!t||!o)return;let s=matchMedia("(min-width: 900px)"),n=null,i=!1,e=0,h=!1;function p(){n||(n=document.createElement("div"),n.className="work-pin",t.parentNode.insertBefore(n,t),n.appendChild(t),document.documentElement.classList.add("work-pinned"))}function f(){n&&(n.parentNode.insertBefore(t,n),n.remove(),n=null,e=0,o.scrollLeft=0,document.documentElement.classList.remove("work-pinned"))}function u(){if(!n)return;let w=Math.max(0,o.scrollWidth-o.clientWidth);e=Math.round(w*1.15),n.style.height=t.offsetHeight+e+"px"}function g(){if(i=!1,!n||e<=0)return;let w=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--head"))||76,k=w+Math.max(16,(innerHeight-w-t.offsetHeight)/2);n.style.setProperty("--pin-top",k+"px");let A=n.getBoundingClientRect(),c=Te((k-A.top)/e),x=Math.max(0,o.scrollWidth-o.clientWidth);o.scrollLeft=c*x}function m(){i||(i=!0,requestAnimationFrame(g))}function l(){s.matches?(p(),u(),g()):f()}let S=!1;o.addEventListener("pointerdown",()=>{h=!0},{passive:!0}),o.addEventListener("touchstart",()=>{h=!0},{passive:!0});function T(){if(S||s.matches||h)return;let w=o.getBoundingClientRect();if(w.top<innerHeight*.72&&w.bottom>0){S=!0;let k=Math.min(o.clientWidth*.55,o.scrollWidth-o.clientWidth),A=performance.now(),c=1600,x=_=>{if(h)return;let M=Te((_-A)/c),Z=M<.5?2*M*M:1-Math.pow(-2*M+2,2)/2;o.scrollLeft=k*Math.sin(Math.min(1,Z)*Math.PI),M<1&&requestAnimationFrame(x)};requestAnimationFrame(x)}}l(),addEventListener("scroll",()=>{m(),T()},{passive:!0}),addEventListener("resize",()=>{l(),T()}),s.addEventListener("change",l),addEventListener("load",()=>{l(),T()}),T()}var N=document.documentElement,R=(t,o=document)=>o.querySelector(t),_e=(t,o=document)=>Array.from(o.querySelectorAll(t)),le=matchMedia("(prefers-reduced-motion: reduce)").matches,C=new URLSearchParams(location.search),v=R(".hero"),ke=R("[data-sample]"),Ae=R(".notice");function ce(){Ae&&N.style.setProperty("--notice",Ae.offsetHeight+"px")}ce();addEventListener("resize",ce);addEventListener("load",ce);if(N.classList.contains("gl")&&v){let t=R(".hero__pin",v),o=()=>{if(v.classList.contains("is-live")||!t)return;let s=v.getBoundingClientRect(),n=Math.min(1,Math.max(0,-s.top/Math.max(1,s.height-t.clientHeight)));if(n>.02){let i=n<.04?0:n<.46?1:n<.62?2:n<.92?3:4;v.classList.add("is-resumed"),v.dataset.stage=String(i)}};o(),addEventListener("load",o),addEventListener("pageshow",o),addEventListener("scroll",o,{passive:!0})}if(N.classList.contains("gl")){if(v){let t=()=>{let o=document.createElement("script");o.src="./assets/js/hero.js",o.async=!0,document.body.appendChild(o)};document.readyState==="complete"?setTimeout(t,0):addEventListener("load",()=>setTimeout(t,0),{once:!0})}if(ke){let t=Ee(ke);t&&C.has("still")&&C.has("plate")&&(N.classList.add("is-still","is-plate"),t.still({sweep:parseFloat(C.get("still"))||0,drops:parseFloat(C.get("drops"))||0,roll:parseFloat(C.get("roll"))||0}))}}le||Le();le||Me();var W=R("#head"),Pe=R("#bar"),De=R("#kontakt"),se=!1;function ue(){se=!1;let t=window.scrollY;if(W.classList.toggle("is-solid",t>Math.max(120,(v?v.offsetHeight:0)-innerHeight*.55)),Pe){let o=v?t>v.offsetHeight-innerHeight*.5:t>400,s=De?De.getBoundingClientRect().top<innerHeight*.35:!1;Pe.classList.toggle("is-on",o&&!s)}}addEventListener("scroll",()=>{se||(se=!0,requestAnimationFrame(ue))},{passive:!0});addEventListener("resize",ue);ue();var U=R(".head__toggle"),Se=R("#nav");function ie(t){W.classList.toggle("is-open",t),U.setAttribute("aria-expanded",String(t)),U.textContent=t?"Zav\u0159\xEDt":"Menu"}U&&Se&&(U.addEventListener("click",()=>ie(!W.classList.contains("is-open"))),Se.addEventListener("click",t=>{t.target.closest("a")&&ie(!1)}),addEventListener("keydown",t=>{t.key==="Escape"&&W.classList.contains("is-open")&&(ie(!1),U.focus())}));_e("[data-video]").forEach(t=>{t.addEventListener("click",o=>{if(o.metaKey||o.ctrlKey||o.shiftKey)return;o.preventDefault();let s=document.createElement("iframe");s.className="video__frame",s.src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(t.dataset.video)+"?autoplay=1&rel=0&playsinline=1",s.title="Video studia Detailing Star",s.allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen",s.allowFullscreen=!0,s.referrerPolicy="strict-origin-when-cross-origin",t.replaceWith(s),s.focus()})});if(!le&&"IntersectionObserver"in window){let t=new IntersectionObserver(o=>{o.forEach(s=>{s.isIntersecting&&(t.unobserve(s.target),s.boundingClientRect.top>innerHeight*.6&&s.target.classList.add("rv-in"))})},{rootMargin:"0px 0px 6% 0px"});_e("[data-reveal]").forEach(o=>t.observe(o))}})();
//# sourceMappingURL=main.js.map
