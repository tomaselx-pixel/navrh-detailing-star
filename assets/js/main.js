(()=>{var Pe="attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}",Ue=`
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
}`,Se=`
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

  // the polishing light: one soft, slightly warm bar crossing the surface
  vec3 col = mix(colU, colP, m);
  float bar = exp(-s * s * 160000.) * .72 + exp(-as * 110.) * .25
            + exp(-as * mix(26., 15., ahead)) * .075 + exp(-as * 5.5) * .018;
  col += mix(warm, vec3(1., .93, .8), a * .6) * bar * (1. + a * .5);

  col *= 1. - .34 * smoothstep(.4, 1.15, length(p * vec2(.72, 1.)));
  col += (hash(frag) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`,Q=t=>Math.min(1,Math.max(0,t));function me(t,o,n){let u=t.createShader(o);if(t.shaderSource(u,n),t.compileShader(u),!t.getShaderParameter(u,t.COMPILE_STATUS))throw new Error(t.getShaderInfoLog(u)||"shader");return u}function ge(t){let o=t.querySelector(".hero__canvas"),n=t.querySelector(".hero__pin"),u=t.querySelector(".hero__logo"),p=u.querySelector("img"),e=o.getContext("webgl",{antialias:!1,alpha:!1,powerPreference:"high-performance"})||o.getContext("experimental-webgl");if(!e)throw new Error("no webgl");let Te=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,Te),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0);function oe(a){let i=e.createProgram();if(e.attachShader(i,me(e,e.VERTEX_SHADER,Pe)),e.attachShader(i,me(e,e.FRAGMENT_SHADER,a)),e.bindAttribLocation(i,0,"a"),e.linkProgram(i),!e.getProgramParameter(i,e.LINK_STATUS))throw new Error("link");return i}let F=oe(Ue),Re=e.getUniformLocation(F,"uRes"),ye=e.getUniformLocation(F,"uLogo"),I=oe(Se);e.useProgram(I);let s={};["uRes","uLogo","uPanel","uCell","uPersp","uCrease","uGap","uShift","uOn","uGlide","uSweep","uDir","uInk","uTex","uBake"].forEach(a=>s[a]=e.getUniformLocation(I,a));let ae=e.createTexture();e.bindTexture(e.TEXTURE_2D,ae),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array(4)),e.uniform1i(s.uTex,0);let C=e.createTexture();e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,C),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.activeTexture(e.TEXTURE0),e.uniform1i(s.uBake,1);let we=e.createFramebuffer(),ie="";function be(){let a=o.width+"x"+o.height+":"+l.map(i=>Math.round(i)).join(",");a!==ie&&(ie=a,e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,C),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,o.width,o.height,0,e.RGBA,e.UNSIGNED_BYTE,null),e.bindFramebuffer(e.FRAMEBUFFER,we),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,C,0),e.useProgram(F),e.uniform2f(Re,o.width,o.height),e.uniform4f(ye,l[0],l[1],l[2],l[3]),e.drawArrays(e.TRIANGLES,0,3),e.bindFramebuffer(e.FRAMEBUFFER,null),e.useProgram(I),e.activeTexture(e.TEXTURE0))}let l=[0,0,1,1],m=document.createElement("canvas"),ne=matchMedia("(pointer: coarse)").matches,_e=matchMedia("(max-height: 540px) and (orientation: landscape)"),Le=ne?2:1.5,re=1,g=1,X=0,se=0,q=0,_=!1,G=!t.hasAttribute("data-bare");function Ae(){if(!_||!G)return;let a=u.getBoundingClientRect(),i=Math.min(2048,Math.max(64,Math.round(a.width*g)));if(i===q)return;q=i,m.width=i,m.height=Math.round(i*a.height/Math.max(1,a.width));let r=m.getContext("2d");r.clearRect(0,0,m.width,m.height),r.drawImage(p,0,0,m.width,m.height),e.bindTexture(e.TEXTURE_2D,ae),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,m)}function B(){let a=n.clientWidth,i=n.clientHeight;if(X===a&&Math.abs(se-i)<90&&o.width){T();return}X=a,se=i,g=Math.max(.75,Math.min(window.devicePixelRatio||1,Le)*re),o.width=Math.round(a*g),o.height=Math.round(i*g),e.viewport(0,0,o.width,o.height),T()}function T(){let a=o.getBoundingClientRect(),i=u.getBoundingClientRect(),r=o.width/Math.max(1,a.width),d=o.height/Math.max(1,a.height);l[0]=(i.left-a.left)*r,l[1]=(a.bottom-i.bottom)*d,l[2]=i.width*r,l[3]=i.height*d,Ae();let y=o.width/o.height,h=y<.8,P=l[3]/o.height;e.uniform2f(s.uRes,o.width,o.height),e.uniform4f(s.uLogo,l[0],l[1],l[2],l[3]),e.uniform1f(s.uCell,P*(h?.3:.27)),e.uniform1f(s.uPersp,h?.7:.85);let U=_e.matches;e.uniform3f(s.uPanel,U?2.6:h?4.33:5.2,h?2:1.75,h?.1:.2),e.uniform1f(s.uGap,U?400:1.6),e.uniform1f(s.uCrease,h?.5:.3);let f=h?.5:.3,S=Math.cos(f),w=-Math.sin(f);e.uniform3f(s.uDir,S,w,.5*(y*Math.abs(S)+Math.abs(w))),e.uniform1f(s.uInk,G&&_?g:0),z=!0}let z=!0,le=!0,R=!1,L=0,O=0,A=0,c=0,x=0,D=0,N=0,H=0,ce=0,fe=0,W=0,Y=0,K=0,V=0,De=0,ue=null,de=!1,Me=0;function $(){let a=t.getBoundingClientRect(),i=Math.max(1,a.height-n.clientHeight),r=Q(-a.top/i),d=Q(r/.9);x=d*d*(3-2*d)*.6+d*.4,t.classList.toggle("is-moving",r>.015),t.classList.toggle("is-done",x>.6)}function he(a){if(L=0,!R)return;O||(O=a,A=a);let i=Math.min(.1,(a-A)/1e3);A=a;let r=(a-O)/1e3,d=1-Math.exp(-i*6.5),y=c;c+=(x-c)*d,Math.abs(x-c)<4e-4&&(c=x),y!==c&&t.style.setProperty("--p",c.toFixed(3)),D+=(H-D)*(1-Math.exp(-i*3)),N+=(ce-N)*(1-Math.exp(-i*3));let h=r<4?(r-.25)/2.7:((r-4)%11-7.6)/3.2,P=c<.02||r<4?-1.1+Q(h)*3:9,U=y!==c||r<4.2||Math.abs(H-D)>5e-4||P<2;if(fe++,U||z||fe%2===0){be();let f=ue;e.uniform1f(s.uOn,1),e.uniform1f(s.uGlide,f?9:P),e.uniform1f(s.uSweep,f?f.sweep:c),e.uniform2f(s.uShift,f?0:D*.035+Math.sin(r*.21)*.006*Math.min(1,r/3),f?0:N*.02+(Math.cos(r*.17)-1)*.005),e.drawArrays(e.TRIANGLES,0,3),z=!1,!de&&_&&++Me>2&&(de=!0,t.classList.add("is-live"))}if(Y<3&&r>.4&&(W+=i,++K===12)){let f=W/K;W=0,K=0;let S=g>1.6?.028:g>1.2?.042:.068,w=g>.8&&f>S;w&&++V>1?(V=0,re*=.76,Y++,X=0,B()):w||(V=0,f<.021&&++De>3&&(Y=3))}L=requestAnimationFrame(he)}function j(){let a=le&&!document.hidden;a&&!R?(R=!0,A=performance.now(),L||(L=requestAnimationFrame(he))):a||(R=!1)}p.decode?p.decode().then(M,M):p.complete?M():p.addEventListener("load",M);function M(){_=p.naturalWidth>0,q=0,T()}return B(),$(),c=x,t.style.setProperty("--p",c.toFixed(3)),addEventListener("scroll",$,{passive:!0}),addEventListener("resize",()=>{B(),$()}),ne||addEventListener("pointermove",a=>{H=a.clientX/innerWidth-.5,ce=a.clientY/innerHeight-.5},{passive:!0}),"IntersectionObserver"in window&&new IntersectionObserver(a=>{le=a[0].isIntersecting,j()}).observe(n),document.addEventListener("visibilitychange",j),o.addEventListener("webglcontextlost",a=>{a.preventDefault(),R=!1,document.documentElement.classList.remove("gl")}),document.fonts&&document.fonts.ready&&document.fonts.ready.then(T),j(),{freeze(a,i){ue=a==null?null:{sweep:a},i!=null&&(G=!i),T()}}}var Z=document.documentElement,E=(t,o=document)=>o.querySelector(t),Ee=(t,o=document)=>Array.from(o.querySelectorAll(t)),v=E(".hero");if(v&&Z.classList.contains("gl"))try{let t=ge(v),o=/[?&]still=([\d.]+)/.exec(location.search);o&&(Z.classList.add("is-still"),t.freeze(parseFloat(o[1]),!0))}catch(t){Z.classList.remove("gl")}var k=E("#head"),pe=E("#bar"),xe=E("#kontakt"),ee=!1;function te(){ee=!1;let t=window.scrollY;if(k.classList.toggle("is-solid",t>Math.max(120,(v?v.offsetHeight:0)-innerHeight*.55)),pe){let o=v?t>v.offsetHeight-innerHeight*.5:t>400,n=xe?xe.getBoundingClientRect().top<innerHeight*.35:!1;pe.classList.toggle("is-on",o&&!n)}}addEventListener("scroll",()=>{ee||(ee=!0,requestAnimationFrame(te))},{passive:!0});addEventListener("resize",te);te();var b=E(".head__toggle"),ve=E("#nav");function J(t){k.classList.toggle("is-open",t),b.setAttribute("aria-expanded",String(t)),b.textContent=t?"Zav\u0159\xEDt":"Menu"}b&&ve&&(b.addEventListener("click",()=>J(!k.classList.contains("is-open"))),ve.addEventListener("click",t=>{t.target.closest("a")&&J(!1)}),addEventListener("keydown",t=>{t.key==="Escape"&&k.classList.contains("is-open")&&(J(!1),b.focus())}));Ee("[data-video]").forEach(t=>{t.addEventListener("click",o=>{if(o.metaKey||o.ctrlKey||o.shiftKey)return;o.preventDefault();let n=document.createElement("iframe");n.className="video__frame",n.src="https://www.youtube-nocookie.com/embed/"+encodeURIComponent(t.dataset.video)+"?autoplay=1&rel=0&playsinline=1",n.title="Video studia Detailing Star",n.allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen",n.allowFullscreen=!0,n.referrerPolicy="strict-origin-when-cross-origin",t.replaceWith(n),n.focus()})});var ke=matchMedia("(prefers-reduced-motion: reduce)").matches;if(!ke&&"IntersectionObserver"in window){let t=new IntersectionObserver(o=>{o.forEach(n=>{n.isIntersecting&&(t.unobserve(n.target),n.boundingClientRect.top>innerHeight*.6&&n.target.classList.add("rv-in"))})},{rootMargin:"0px 0px 6% 0px"});Ee("[data-reveal]").forEach(o=>t.observe(o))}})();
