/* Kaze: żywa makieta góry. Geometria i światło policzone w Blenderze (Cycles), tu tylko sklejanie pór dnia, kamera i ruch.
   Czyste WebGL2, bez bibliotek. window.KazeGora(canvas, opcje) -> sterowanie z site.js */
(function () {
  'use strict';
  var PI = Math.PI, K = 1000;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function sm(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  /* ---------- światło pór dnia: ile którego światła z Blendera i w jakim kolorze ---------- */
  // A świt, B rano, C południe, D popołudnie, S niebo, L lampy
  var DAY = {
    swit: { A: 3.7, B: 0, C: 0, D: 0, S: 0.66, L: 0, sun: [1, 0.45, 0.43], sky: [0.17, 0.28, 1], exp: 1.34 },
    rano: { A: 0, B: 2.7, C: 0, D: 0, S: 1.0, L: 0, sun: [1, 0.91, 0.82], sky: [0.5, 0.68, 1], exp: 1.42 },
    dzien: { A: 0, B: 0.9, C: 1.9, D: 0, S: 1.05, L: 0, sun: [1, 0.95, 0.9], sky: [0.52, 0.7, 1], exp: 1.42 },
    zloto: { A: 0, B: 0, C: 0, D: 3.9, S: 0.6, L: 0, sun: [1, 0.5, 0.38], sky: [0.24, 0.31, 0.95], exp: 1.15 },
    noc: { A: 0, B: 0, C: 0, D: 0, S: 0.17, L: 2.6, sun: [1, 0.9, 0.8], sky: [0.16, 0.29, 1], exp: 1.05 },
    maj: { A: 0, B: 1.5, C: 1.5, D: 0, S: 0.95, L: 0, sun: [1, 0.94, 0.84], sky: [0.58, 0.76, 1], exp: 1.05 }
  };
  var SUN = { A: [62, 13], B: [42, 31], C: [262, 50], D: [243, 14] };
  function dir(az, alt) { var a = az * PI / 180, h = alt * PI / 180; return [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)]; }
  var SD = [dir.apply(0, SUN.A), dir.apply(0, SUN.B), dir.apply(0, SUN.C), dir.apply(0, SUN.D)];

  var SDA = new Float32Array([].concat(SD[0], SD[1], SD[2], SD[3]));

  /* ---------- macierze ---------- */
  function mul(a, b) { var o = new Float32Array(16), i, j, k, s; for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { s = 0; for (k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
  function look(e, t) {
    var zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    var xx = -zy, xy = zx, xl = Math.hypot(xx, xy) || 1; xx /= xl; xy /= xl;
    var yx = -zz * xy, yy = zz * xx, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, 0, yz, zz, 0, -(xx * e[0] + xy * e[1]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  function persp(fov, asp, n, f, ox, oy) { var t = 1 / Math.tan(fov * PI / 360), q = 1 / (n - f); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -ox, -oy, (f + n) * q, -1, 0, 0, 2 * f * n * q, 0]); }
  function inv(m) {
    var o = new Float32Array(16), a = m, b = [], d;
    b[0] = a[0] * a[5] - a[1] * a[4]; b[1] = a[0] * a[6] - a[2] * a[4]; b[2] = a[0] * a[7] - a[3] * a[4]; b[3] = a[1] * a[6] - a[2] * a[5]; b[4] = a[1] * a[7] - a[3] * a[5]; b[5] = a[2] * a[7] - a[3] * a[6];
    b[6] = a[8] * a[13] - a[9] * a[12]; b[7] = a[8] * a[14] - a[10] * a[12]; b[8] = a[8] * a[15] - a[11] * a[12]; b[9] = a[9] * a[14] - a[10] * a[13]; b[10] = a[9] * a[15] - a[11] * a[13]; b[11] = a[10] * a[15] - a[11] * a[14];
    d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
    o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
    o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
    o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
    return o;
  }

  /* ---------- shadery ---------- */
  var HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
  var UNI = 'uniform mat4 uVP;uniform float uR,uRise,uTime,uWp,uMap;uniform vec2 uWd;uniform vec3 uEye;\n' +
    'uniform vec4 uW;uniform vec2 uSL;uniform vec3 uSun,uSky;uniform float uExp;\n' +
    'float rise(vec2 p){float w=clamp(uRise*1.7-length(p)/uR*.7,0.,1.);float e=1.-pow(1.-w,3.);return e+sin(w*3.1416)*.045*(1.-w);}\n' +
    'float summer(vec2 p){return smoothstep(-.012,.012,uWp-dot(p,uWd));}\n';
  // AgX (odpowiednik „Medium High Contrast” z Blendera)
  var TONE = 'vec3 agx(vec3 v){const mat3 a=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);' +
    'v=a*v;v=clamp(log2(max(v,1e-10)),-12.47393,4.026069);v=(v+12.47393)/16.5;vec3 x=v,x2=x*x,x4=x2*x2;v=15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;' +
    'v=clamp(v,0.,1.);v=mix(v,v*v*(3.-2.*v),.62);float l=dot(v,vec3(.2126,.7152,.0722));v=l+(v-l)*1.26;' +
    'const mat3 b=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);return clamp(b*v,0.,1.);}\n';
  // cztery słońca w jednej teksturze (P), niebo, lampy, stok i las w drugiej (Q): trzy odczyty na piksel zamiast dziewięciu
  var LIGHT = 'uniform sampler2D tP,tQ;uniform vec4 uSc;uniform float uScS;\n' +
    'vec3 light(vec4 q){vec4 a=pow(texture(tP,vU),vec4(2.2));vec2 b=pow(q.xy,vec2(2.2));return dot(a*uSc,uW)*uSun+b.x*uScS*uSL.x*uSky+b.y*uSL.y*vec3(1.,.9,.78);}\n';

  var V_TER = HEAD + UNI + 'in vec3 aP;out vec3 vP;out vec2 vU;out float vH;uniform float uHW;void main(){vH=aP.z;vec3 p=vec3(aP.xy,aP.z*rise(aP.xy));vP=p;vU=aP.xy/(2.*uHW)+.5;vU.y=1.-vU.y;gl_Position=uVP*vec4(p,1.);}';
  var F_TER = HEAD + UNI + TONE + 'in vec3 vP;in vec2 vU;in float vH;out vec4 o;' + LIGHT + 'uniform sampler2D tO;uniform vec4 uMeet;uniform vec4 uPing;uniform float uZk;\n' +
    'float ln(float x,float w){float d=fwidth(x);float f=abs(fract(x-.5)-.5);return 1.-smoothstep(w*d,(w+1.2)*d,f);}\n' +
    'float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +
    'float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}\n' +
    'void main(){vec4 q=texture(tQ,vU);float m=q.z,fo=q.w;vec3 L=light(q);float ris=clamp(uRise*1.7-length(vP.xy)/uR*.7,0.,1.);\n' +
    // śnieg: ubity stok jaśniejszy, sztruks w poprzek osi trasy, poza trasą lekko błękitny
    'float off=(texture(tO,vU).r-.5)*160.;float px=fwidth(off);float cor=sin(off*2.2)*.5+.5;cor=mix(.5,cor,clamp(1.-px*1.1,0.,1.));\n' +
    'float gr=.5,nr=clamp(1.6-length(uEye-vP)*.35,0.,1.);if(nr>0.)gr=mix(.5,ns(vP.xy*260.)*.5+ns(vP.xy*900.)*.5,nr);\n' +
    'vec3 sn=mix(vec3(.80,.83,.87),vec3(.93,.94,.95),m)*(1.+.07*(cor-.5)*m)*(1.+.10*(gr-.5)*(1.-m));\n' +
    // lato: trawa na stokach, ściółka w lesie
    'float s=summer(vP.xy);vec3 alb=sn;if(s>0.){float n=ns(vP.xy*9.)*.6+ns(vP.xy*31.)*.4;vec3 gra=mix(vec3(.20,.29,.095),vec3(.33,.37,.15),n);gra=mix(gra,vec3(.36,.36,.17),smoothstep(1.35,1.85,vP.z)*.6);vec3 flo=vec3(.06,.095,.05);vec3 su=mix(gra,flo,fo*(1.-m)*.85)*(1.+.25*(ns(vP.xy*120.)-.5));alb=mix(sn,su,s);}\n' +
    'vec3 c=alb*L*uExp;\n' +
    // ślad zbiórki i pinga: pierścienie rozchodzące się po śniegu
    'if(uMeet.w>0.){float d=length(vP.xy-uMeet.xy);float t=uMeet.z;float r1=fract(t*.35)*.55;float g=smoothstep(.022,.0,abs(d-r1))*(1.-r1/.55)+smoothstep(.10,.0,d)*.55;c+=vec3(1.,.28,.42)*g*1.5*uMeet.w;}\n' +
    'if(uPing.w>0.){float d=length(vP.xy-uPing.xy);float r=uPing.z*.9;c+=vec3(1.,.62,.1)*smoothstep(.03,.0,abs(d-r))*max(0.,1.-uPing.z)*2.*uPing.w;}\n' +
    'c=agx(c);\n' +
    // krawędź zima/lato
    'float e=abs(uWp-dot(vP.xy,uWd));if(uWp>-90.&&uWp<90.)c=mix(c,vec3(.96,.59,.67),smoothstep(.016,.006,e));\n' +
    // płaska mapa na start: papier, poziomice, trasy
    'float mp=max(uMap,1.-smoothstep(.0,.55,ris));if(mp>.001){float el=vH/uZk;float ct=ln(el/.02,.55)*.35+ln(el/.1,.8)*.65;vec3 pa=mix(vec3(.16,.31,.86),vec3(.20,.36,.93),fo);pa=mix(pa,vec3(.95,.96,1.),m*.95);pa=mix(pa,mix(vec3(.55,.68,1.),vec3(.40,.52,.95),m),ct*(1.-m*.6));c=mix(c,pa,mp);}\n' +
    'o=vec4(c,1.);}';

  // drzewa i domy: bryły z normalnymi, światło z widoczności policzonej w Blenderze
  var V_TREE = HEAD + UNI + TONE + 'in vec3 aP;in vec3 aN;in float aS;in vec3 iP;in vec2 iS;in uvec2 iV;in vec2 iA;out vec3 vC;uniform vec3 uSD[4];uniform float uH;\n' +
    'float vb(uint v,int i,float t){float a=float((v>>uint(i*4))&3u)/3.;float b=float((v>>uint(i*4+2))&3u)/3.;return mix(a,b,t);}\n' +
    'void main(){float w=clamp(uRise*1.7-length(iP.xy)/uR*.7,0.,1.);float g=smoothstep(.45,1.,w);g=g+sin(g*3.1416)*.25*(1.-g);float a=iS.y*6.2832,ca=cos(a),sa=sin(a);mat2 r=mat2(ca,sa,-sa,ca);float h=uH*iS.x*g;\n' +
    'vec3 p=vec3(iP.xy+r*aP.xy*h,iP.z*rise(iP.xy)-.002+aP.z*h);vec3 n=vec3(r*aN.xy,aN.z);float t=clamp((aP.z-.3)/.55,0.,1.);\n' +
    'float s=0.;for(int i=0;i<4;i++)if(uW[i]>.001){float d=max(dot(n,uSD[i]),0.)*.88+.12;s+=uW[i]*d*vb(iV.x,i,t);}\n' +
    'float ao=mix(iA.x,iA.y,t);ao=ao*ao*.75+.06;vec3 L=s*uSun+uSky*uSL.x*ao*(.45+.55*clamp(n.z*.5+.5,0.,1.))+uSun*(uW.x+uW.y+uW.z+uW.w)*.035*(1.-t*.5);\n' +
    'float sn=smoothstep(.40,.50,n.z+aS*.30+t*.10);float su=summer(iP.xy);vec3 leaf=mix(vec3(.026,.07,.075),mix(vec3(.045,.085,.05),vec3(.085,.125,.05),iS.y*iS.y),su);sn*=1.-su;\n' +
    'vec3 alb=mix(leaf,vec3(.82,.85,.90),sn);vC=agx(alb*L*uExp);gl_Position=uVP*vec4(p,1.);}';
  var F_VC = HEAD + 'in vec3 vC;out vec4 o;void main(){o=vec4(vC,1.);}';

  var V_HOUSE = HEAD + UNI + 'in vec3 aP;in vec3 aN;in vec3 aC;in vec4 iP;in float iK;out vec3 vC,vQ;out float vR,vS;uniform vec3 uSD[4];void main(){float w=clamp(uRise*1.7-length(iP.xy)/uR*.7,0.,1.);float g=smoothstep(.5,1.,w);float ca=cos(iP.w),sa=sin(iP.w);mat2 r=mat2(ca,sa,-sa,ca);float h=.046*iK*g;vec3 p=vec3(iP.xy+r*aP.xy*h,iP.z*rise(iP.xy)-.003+aP.z*h);vec3 n=vec3(r*aN.xy,aN.z);\n' +
    'float s=0.;for(int i=0;i<4;i++)s+=uW[i]*max(dot(n,uSD[i]),0.)*.95;vec3 L=s*uSun+uSky*uSL.x*(.5+.45*n.z);float su=summer(iP.xy);vec3 al=aC.x>.5?mix(vec3(.85,.87,.9),vec3(.34,.12,.08),su):vec3(.42,.27,.18)*(.7+.6*fract(iK*7.3));vC=al*L*uExp;vQ=aP;vR=aC.x;vS=iK;gl_Position=uVP*vec4(p,1.);}';
  var F_HOUSE = HEAD + UNI + TONE + 'in vec3 vC,vQ;in float vR,vS;out vec4 o;void main(){vec3 c=vC;float nt=clamp(uSL.y,0.,1.);if(vR<.5){vec2 q=fract(vec2((vQ.x+vQ.y)*4.2+.5,vQ.z*3.4));vec2 id=floor(vec2((vQ.x+vQ.y)*4.2+.5,vQ.z*3.4));float on=step(.38,fract(sin(dot(id,vec2(12.9,78.2))+vS*91.7)*4375.5));float wn=step(.3,q.x)*step(q.x,.72)*step(.28,q.y)*step(q.y,.75)*on;c=mix(c,vec3(1.,.62,.26)*1.6,wn*nt);}o=vec4(agx(c),1.);}';

  // brzeg makiety z poziomicami co 20 m
  var V_WALL = HEAD + UNI + 'in vec3 aP;in vec2 aN;out vec3 vP;out vec2 vN;out float vZ;void main(){float z=aP.z>0.?aP.z*rise(aP.xy):aP.z;vP=vec3(aP.xy,z);vZ=aP.z;vN=aN;gl_Position=uVP*vec4(vP,1.);}';
  var F_WALL = HEAD + UNI + TONE + 'in vec3 vP;in vec2 vN;in float vZ;out vec4 o;uniform vec3 uSD[4];uniform vec3 uWallA,uWallB;uniform float uZk;void main(){float s=0.;for(int i=0;i<4;i++)s+=uW[i]*max(dot(vec3(vN,0.),uSD[i]),0.);float l=clamp(s*.16*dot(uSun,vec3(.33))+.30*uSL.x+.12,0.,1.);float x=(vP.z/max(rise(vP.xy),.02))/uZk/.02;x=vP.z<0.?vP.z/uZk/.02:x;float d=fwidth(x);float f=abs(fract(x-.5)-.5);float c=1.-smoothstep(.7*d,1.9*d,f);c*=clamp(1.2-d*1.6,0.,1.);vec3 col=mix(uWallA,uWallB,l);col=mix(col,col*1.0+vec3(.16,.19,.26),c*.8);o=vec4(col,1.);}';

  // linie: trasy, wyciągi, ślady, wiatr. Szerokość w pikselach
  var V_LINE = HEAD + UNI + 'in vec3 aA;in vec3 aB;in vec4 aQ;out float vU,vV,vK;uniform vec2 uPx;uniform float uWid,uLift,uExt;void main(){vec3 a=vec3(aA.xy,aA.z*rise(aA.xy)+uLift),b=vec3(aB.xy,aB.z*rise(aB.xy)+uLift);vec4 A=uVP*vec4(a,1.),B=uVP*vec4(b,1.);A.w=max(A.w,.001);B.w=max(B.w,.001);vec2 sa=A.xy/A.w*uPx,sb=B.xy/B.w*uPx;vec2 d=sb-sa;float l=length(d);d=l>1e-4?d/l:vec2(1,0);vec2 n=vec2(-d.y,d.x);vec4 P=aQ.x<.5?A:B;P.xy+=(n*aQ.y+d*(aQ.x*2.-1.)*uExt)*uWid/uPx*P.w;P.z-=.0006*P.w;vU=aQ.x<.5?aQ.z:aQ.w;vV=aQ.y;vK=summer(aA.xy);gl_Position=P;}';
  var F_LINE = HEAD + UNI + 'in float vU,vV,vK;out vec4 o;uniform vec4 uC,uC2;uniform vec2 uCut;uniform vec3 uDash;uniform float uSeason,uWid;uniform float uSpd;void main(){if(vU<uCut.x||vU>uCut.y)discard;if(uDash.x>0.&&fract(vU/uDash.x-uDash.z)>uDash.y)discard;float a=1.-smoothstep(1.-1.6/max(uWid,1.6),1.,abs(vV));float t=uSpd>0.?smoothstep(.2,.95,.5+.5*sin(vU*uSpd)*.6+.2*sin(vU*uSpd*2.7)):0.;vec4 c=mix(uC,uC2,t);if(uSeason>.5)a*=vK;else if(uSeason<-.5)a*=1.-vK;float tail=uCut.y-uCut.x<50.&&uDash.x<0.?smoothstep(uCut.x,uCut.y,vU):1.;o=vec4(c.rgb,1.)*c.a*a*tail;}';

  // proste bryły: słupy, krzesełka
  var V_BOX = HEAD + UNI + TONE + 'in vec3 aP;in vec3 aN;in vec4 iP;in vec4 iD;out vec3 vC;uniform vec3 uSD[4];void main(){float ca=cos(iP.w),sa=sin(iP.w);mat2 r=mat2(ca,sa,-sa,ca);float g=smoothstep(.7,1.,uRise);vec3 q=aP*iD.xyz*vec3(1.,1.,g);vec3 p=vec3(iP.xy+r*q.xy,iP.z*rise(iP.xy)+q.z);vec3 n=vec3(r*aN.xy,aN.z);float s=0.;for(int i=0;i<4;i++)s+=uW[i]*max(dot(n,uSD[i]),0.);vec3 al=iD.w<.5?vec3(.10,.12,.17):iD.w<1.5?vec3(.06,.13,.62):vec3(.95,.5,.58);vC=agx(al*(s*uSun+uSky*uSL.x*(.6+.4*n.z)+uSL.y*vec3(.10,.09,.08))*uExp);gl_Position=uVP*vec4(p,1.);}';

  // światła lamp nocą
  var V_LAMP = HEAD + UNI + 'in vec3 aP;out float vA;uniform float uDpr;void main(){vec3 p=vec3(aP.xy,aP.z*rise(aP.xy)+.07);gl_Position=uVP*vec4(p,1.);gl_PointSize=clamp(150./gl_Position.w,5.,46.)*uDpr;vA=uSL.y;}';
  var F_LAMP = HEAD + 'in float vA;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.;float g=exp(-d*d*5.)*.55+smoothstep(.22,.06,d);g*=clamp(vA,0.,1.)*smoothstep(1.,.7,d);o=vec4(vec3(1.,.93,.82)*g,g*.55);}';

  var V_SHADOW = HEAD + 'in vec2 aP;out vec2 vP;uniform mat4 uVP;uniform float uZ;void main(){vP=aP;gl_Position=uVP*vec4(aP*4.6,uZ,1.);}';
  var F_SHADOW = HEAD + 'in vec2 vP;out vec4 o;uniform vec4 uC;void main(){float d=length(vP)*4.6;float a=1.-smoothstep(2.1,4.4,d);a=a*a*uC.a;o=vec4(uC.rgb*a,a);}';

  // tło nieba i mgła pod tekstem: rysowane tutaj, żeby przeglądarka nie malowała ich od nowa przy każdym ruchu
  var V_FS = HEAD + 'void main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,1.,1.);}';
  var F_BG = HEAD + 'out vec4 o;uniform vec3 uA,uB;uniform vec2 uRes;void main(){o=vec4(mix(uB,uA,gl_FragCoord.y/uRes.y),1.);}';
  var F_FOG = HEAD + 'out vec4 o;uniform vec3 uA,uB;uniform vec2 uRes,uM;uniform float uTop;\n' +
    'float sd(float x){x/=.66;return x<.38?1.:x<.56?mix(1.,.82,(x-.38)/.18):max(0.,mix(.82,0.,(x-.56)/.44));}\n' +
    'void main(){vec2 p=gl_FragCoord.xy/uRes;float y=(uRes.y-gl_FragCoord.y)/uTop;float t=1.-clamp((y-.3)/.7,0.,1.);vec3 f=mix(uB,uA,.45);vec4 c=vec4(uA*t,t);float l=sd(p.x)*uM.x;c=vec4(f*l,l)+c*(1.-l);l=sd(1.-p.x)*uM.y;c=vec4(f*l,l)+c*(1.-l);o=c;}';
  var F_COPY = HEAD + 'out vec4 o;uniform sampler2D tI;uniform float uN;void main(){o=vec4(texture(tI,gl_FragCoord.xy/uN).r);}';

  /* ---------- bryły ---------- */
  function tri(V, F, extra) { // osobne wierzchołki z normalną ściany
    var P = [], N = [], X = [];
    F.forEach(function (f, fi) {
      var a = V[f[0]], b = V[f[1]], c = V[f[2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      var n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(n[0], n[1], n[2]) || 1;
      [a, b, c].forEach(function (p) { P.push(p[0], p[1], p[2]); N.push(n[0] / l, n[1] / l, n[2] / l); if (extra) extra(X, fi, p); });
    });
    return { p: new Float32Array(P), n: new Float32Array(N), x: new Float32Array(X), count: P.length / 3 };
  }
  function tree(seg, tiers, nz) { // nz: z daleka jeden stożek udaje dwa piętra, więc normalna dostaje ich pochylenie
    var s = 7, r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; }, V = [], F = [];
    tiers.forEach(function (q) {
      var o = V.length, ph = r(), i, a, k; for (i = 0; i < seg; i++) { a = (i + ph) * 2 * PI / seg; k = q[1] * (0.86 + r() * 0.28); V.push([Math.cos(a) * k, Math.sin(a) * k, q[0] - r() * 0.05]); }
      V.push([0, 0, q[2]]); for (i = 0; i < seg; i++) F.push([o + i, o + (i + 1) % seg, o + seg]);
    });
    var rn = [], o = tri(V, F, function (X, fi) { if (rn[fi] == null) rn[fi] = nz ? [0.75, 0.1, 0.45, -0.2, 0.6][fi % 5] : r(); X.push(rn[fi] * 2 - 1); });
    if (nz) for (var i = 0; i < o.n.length; i += 3) { var h = Math.hypot(o.n[i], o.n[i + 1]), k = Math.sqrt(1 - nz * nz) / h; o.n[i] *= k; o.n[i + 1] *= k; o.n[i + 2] = nz; }
    return o;
  }
  var TREES = [[7, [[0.10, 0.30, 0.52], [0.33, 0.235, 0.76], [0.58, 0.15, 1]]], [5, [[0.1, 0.30, 0.66], [0.46, 0.19, 1]]], [4, [[0.1, 0.27, 1]], 0.40]];
  function house() {
    var V = [[-0.5, -0.35, 0], [0.5, -0.35, 0], [0.5, 0.35, 0], [-0.5, 0.35, 0], [-0.5, -0.35, 0.38], [0.5, -0.35, 0.38], [0.5, 0.35, 0.38], [-0.5, 0.35, 0.38], [-0.5, 0, 0.78], [0.5, 0, 0.78], [-0.58, -0.45, 0.32], [0.58, -0.45, 0.32], [0.58, 0, 0.84], [-0.58, 0, 0.84], [-0.58, 0.45, 0.32], [0.58, 0.45, 0.32]];
    var F = [[0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [5, 6, 9], [3, 0, 4], [3, 4, 7], [4, 8, 7], [10, 11, 12], [10, 12, 13], [14, 13, 12], [14, 12, 15]];
    return tri(V, F, function (X, fi) { X.push(fi > 9 ? 1 : 0, 0, 0); });
  }
  function box() {
    var V = [], F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
    [0, 1].forEach(function (z) { V.push([-0.5, -0.5, z], [0.5, -0.5, z], [0.5, 0.5, z], [-0.5, 0.5, z]); });
    return tri(V, F);
  }

  function gunzip(buf) { return new Response(new Response(buf).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }

  window.KazeGora = function (cv, opt) {
    var base = opt.base || '/gora/', q = opt.v ? '?v=' + opt.v : '', small = !!opt.small;
    var gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep });
    if (!gl || typeof DecompressionStream === 'undefined') return null;
    var J, HM, N, HW, R, api = { ready: false }, progs = {}, tex = {}, geo = {}, W = 1, H = 1, dpr = 1, VP, IVP, eye = [0, 0, 0];
    var st = { az: 318, el: 20, dist: 10.4, tx: 0, ty: 0, tz: 0.62, fov: 30, ox: 0, oy: 0, rise: 0, map: 0, wipe: -99, wd: [1, 0], day: {}, time: 0, meet: [0, 0, 0, 0], ping: [0, 0, 0, 0], routes: 1, wind: 1 };
    var lw = { A: 0, B: 0, C: 0, D: 0, S: 0.6, L: 0, sun: [1, 1, 1], sky: [1, 1, 1], exp: 1 }, wall = [[0.02, 0.08, 0.5], [0.2, 0.36, 0.95]];

    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    function prog(name, v, f) {
      var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
      progs[name] = { p: p, u: {}, a: {} }; return progs[name];
    }
    function link(name) {
      var g = progs[name], p = g.p, i, n, x;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { var s = gl.getAttachedShaders(p); throw new Error(name + ': ' + gl.getProgramInfoLog(p) + (gl.getShaderInfoLog(s[0]) || '') + (gl.getShaderInfoLog(s[1]) || '')); }
      n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (i = 0; i < n; i++) { x = gl.getActiveUniform(p, i); g.u[x.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, x.name); }
      n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); for (i = 0; i < n; i++) { x = gl.getActiveAttrib(p, i); g.a[x.name] = gl.getAttribLocation(p, x.name); }
    }
    function buf(d, t, dyn) { var b = gl.createBuffer(); gl.bindBuffer(t || gl.ARRAY_BUFFER, b); gl.bufferData(t || gl.ARRAY_BUFFER, d, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return b; }
    function attr(loc, b, n, type, norm, stride, off, div, int) {
      if (loc == null || loc < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc);
      if (int) gl.vertexAttribIPointer(loc, n, type, stride || 0, off || 0); else gl.vertexAttribPointer(loc, n, type || gl.FLOAT, !!norm, stride || 0, off || 0);
      if (div) gl.vertexAttribDivisor(loc, div);
    }
    var unit = 0;
    function texture(name, img, mip) {
      var t = gl.createTexture(); tex[name] = { t: t, u: unit++ }; gl.activeTexture(gl.TEXTURE0 + tex[name].u); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
      if (img && mip !== false) gl.generateMipmap(gl.TEXTURE_2D); par(!!img && mip !== false);
    }
    function par(mip) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af && mip) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, small ? 2 : 4);
    }
    // jasności światła leżą w kanałach dwóch tekstur RGBA; każda mapa wchodzi do swojego kanału, gdy się pobierze
    var pk = {}, have = {}, fb = null, CHN = { A: ['P', 0], B: ['P', 1], C: ['P', 2], D: ['P', 3], S: ['Q', 0], L: ['Q', 1], M: ['Q', 2], F: ['Q', 3] };
    function packed(name, n) {
      var t = gl.createTexture(); pk[name] = tex[name] = { t: t, u: unit++, n: n }; gl.activeTexture(gl.TEXTURE0 + pk[name].u); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(n)) + 1, gl.RGBA8, n, n); par(true);
    }
    function put(k, img, mip) {
      var c = CHN[k], d = pk[c[0]], t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      fb = fb || gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, d.t, 0);
      gl.viewport(0, 0, d.n, d.n); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.colorMask(c[1] === 0, c[1] === 1, c[1] === 2, c[1] === 3);
      gl.useProgram(progs.copy.p); gl.uniform1i(progs.copy.u.tI, 7); gl.uniform1f(progs.copy.u.uN, d.n); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.deleteTexture(t);
      if (mip) { gl.activeTexture(gl.TEXTURE0 + d.u); gl.bindTexture(gl.TEXTURE_2D, d.t); gl.generateMipmap(gl.TEXTURE_2D); } have[k] = true; if (img.close) img.close();
    }
    var empty = gl.createVertexArray();
    function tagImage(f) { return new Promise(function (ok, no) { var i = new Image(); i.decoding = 'async'; i.crossOrigin = 'anonymous'; i.onload = function () { ok(i); }; i.onerror = no; i.src = base + f + q; }); }
    // dekodowanie poza głównym wątkiem, żeby dociągana mapa nie zatrzymała przewijania
    function image(f) {
      if (typeof createImageBitmap !== 'function') return tagImage(f);
      return fetch(base + f + q).then(function (r) { if (!r.ok) throw new Error(f); return r.blob(); }).then(function (b) { return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }).catch(function () { return tagImage(f); });
    }
    function nap() { return new Promise(function (ok) { setTimeout(ok, 0); }); }

    /* wysokość z siatki (km, z przewyższeniem) */
    function hz(x, y) {
      var u = clamp((x + HW) / (2 * HW), 0, 1) * (N - 1), v = clamp((HW - y) / (2 * HW), 0, 1) * (N - 1), i = Math.min(u | 0, N - 2), j = Math.min(v | 0, N - 2), a = u - i, b = v - j, o = j * N + i;
      return (HM[o] * (1 - a) + HM[o + 1] * a) * (1 - b) + (HM[o + N] * (1 - a) + HM[o + N + 1] * a) * b;
    }
    api.hz = hz;
    api.ele = function (x, y) { return hz(x, y) * K / J.ZX + J.Z0; };

    function parse(ab) {
      var dv = new DataView(ab), n = dv.getUint32(0, true); J = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))); N = J.N; HW = J.W / 2 / K; R = J.R / K;
      var o = 4 + n, B = new Uint8Array(ab), nn = N * N, i, j, v; HM = new Float32Array(nn); var I = new Int32Array(nn);
      for (i = 0; i < nn; i++) { v = B[o + i] | (B[o + nn + i] << 8); if (v > 32767) v -= 65536; I[i] = v; }
      for (j = 1; j < N; j++) I[j * N] += I[(j - 1) * N];
      for (j = 0; j < N; j++) for (i = 1; i < N; i++) I[j * N + i] += I[j * N + i - 1];
      for (i = 0; i < nn; i++) HM[i] = I[i] / 10 / K;
      o += 2 * nn; var T = J.trees, x = 0, y = 0, D = new ArrayBuffer(T * 20), f = new Float32Array(D), u8 = new Uint8Array(D), u16 = new Uint16Array(D);
      for (i = 0; i < T; i++) {
        x += ((B[o + i] | (B[o + T + i] << 8)) << 16) >> 16; y += ((B[o + 2 * T + i] | (B[o + 3 * T + i] << 8)) << 16) >> 16;
        var px = (x & 65535) / 65535 * 2 * HW - HW, py = (y & 65535) / 65535 * 2 * HW - HW;
        f[i * 5] = px; f[i * 5 + 1] = py; f[i * 5 + 2] = hz(px, py); u8[i * 20 + 12] = B[o + 4 * T + i]; u8[i * 20 + 13] = B[o + 5 * T + i];
        u8[i * 20 + 14] = B[o + 8 * T + i]; u8[i * 20 + 15] = B[o + 9 * T + i]; u16[i * 10 + 8] = B[o + 6 * T + i] | (B[o + 7 * T + i] << 8);
      }
      api.data = J; return D;
    }

    var LQ = [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]];
    function line(name, pts, more) { // pts: [[x,y,z]...] km; more: kolejne łamane w tym samym buforze
      var P = more ? [pts].concat(more) : [pts], n = P.reduce(function (a, p) { return a + p.length - 1; }, 0), d = new Float32Array(n * 60), L = 0, U = new Float32Array(n + 1), i, k, m, o = 0, w = 0;
      P.forEach(function (pts) {
        for (i = 0; i < pts.length - 1; i++) {
          var a = pts[i], b = pts[i + 1], s = Math.hypot(b[0] - a[0], b[1] - a[1]); U[w++] = L;
          for (k = 0; k < 6; k++) { m = LQ[k]; d[o++] = a[0]; d[o++] = a[1]; d[o++] = a[2]; d[o++] = b[0]; d[o++] = b[1]; d[o++] = b[2]; d[o++] = m[0]; d[o++] = m[1]; d[o++] = L; d[o++] = L + s; }
          L += s;
        }
      });
      U[w] = L; var g = geo[name] || (geo[name] = { vao: gl.createVertexArray(), b: gl.createBuffer() }); gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, g.b); gl.bufferData(gl.ARRAY_BUFFER, d, more ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      var A = progs.line.a; attr(A.aA, g.b, 3, gl.FLOAT, 0, 40, 0); attr(A.aB, g.b, 3, gl.FLOAT, 0, 40, 12); attr(A.aQ, g.b, 4, gl.FLOAT, 0, 40, 24); g.n = n; g.L = L; g.U = U; return g;
    }
    function seg(U, n, x) { var a = 0, b = n; while (a < b) { var m = (a + b) >> 1; if (U[m] < x) a = m + 1; else b = m; } return a; }
    api.line = function (name, xy, up) { return line(name, xy.map(function (p) { return [p[0], p[1], hz(p[0], p[1]) + (up || 0.004)]; })); };
    api.raw = function (name, pts) { return line(name, pts); };
    function lift3(g, up) { return pairs(g).map(function (p) { return [p[0], p[1], hz(p[0], p[1]) + up]; }); }
    function pairs(g) { var r = [], i; for (i = 0; i < g.length; i += 2) r.push([g[i] / K, g[i + 1] / K]); return r; }
    api.pairs = pairs;

    var lifts = [], boxes, nb = 0, ns = 0, DYN, cells = [], lod = [];
    function buildTer() {
      var NR = small ? 100 : 190, P = [0, 0, hz(0, 0)], off = [0], i, j, s, F = [], a, A;
      for (i = 1; i <= NR; i++) { off.push(P.length / 3); var r = R * i / NR; for (j = 0; j < 6 * i; j++) { a = j * 2 * PI / (6 * i); var x = Math.cos(a) * r, y = Math.sin(a) * r; P.push(x, y, hz(x, y)); } }
      for (i = 1; i <= NR; i++) { var n = 6 * i, m = 6 * (i - 1), o = off[i], q0 = off[i - 1]; for (s = 0; s < 6; s++) for (j = 0; j < i; j++) { var c = q0 + (m ? (s * (i - 1) + j) % m : 0); F.push(o + (s * i + j) % n, o + (s * i + j + 1) % n, c); if (j < i - 1) F.push(c, o + (s * i + j + 1) % n, q0 + (s * (i - 1) + j + 1) % m); } }
      geo.ter = { vao: gl.createVertexArray(), n: F.length }; gl.bindVertexArray(geo.ter.vao); attr(progs.ter.a.aP, buf(new Float32Array(P)), 3); buf(new Uint32Array(F), gl.ELEMENT_ARRAY_BUFFER);
      // brzeg: te same punkty co ostatni pierścień
      var W2 = [], base0 = -0.07, nn = 6 * NR, e = off[NR] * 3;
      for (j = 0; j <= nn; j++) { i = e + (j % nn) * 3; var nx = P[i] / R, ny = P[i + 1] / R; W2.push(P[i], P[i + 1], P[i + 2], nx, ny, P[i], P[i + 1], base0, nx, ny); }
      geo.wall = { vao: gl.createVertexArray(), n: (nn + 1) * 2 }; gl.bindVertexArray(geo.wall.vao); var wb = buf(new Float32Array(W2)); attr(progs.wall.a.aP, wb, 3, gl.FLOAT, 0, 20, 0); attr(progs.wall.a.aN, wb, 2, gl.FLOAT, 0, 20, 12);
      geo.sh = { vao: gl.createVertexArray(), n: 6 }; gl.bindVertexArray(geo.sh.vao); attr(progs.sh.a.aP, buf(new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])), 2);
    }
    // las w kaflach: rysujemy tylko te w kadrze, od najbliższych, a daleki kafel dostaje prostsze drzewa
    function buildTrees(TD) {
      var A = progs.tree.a, nt = J.trees, G = 6, f = new Float32Array(TD), u = new Uint32Array(TD), cnt = new Uint32Array(G * G + 1), id = new Uint8Array(nt), i, k, out = new Uint32Array(nt * 5), O;
      for (i = 0; i < nt; i++) { k = clamp(((f[i * 5] / R + 1) / 2 * G) | 0, 0, G - 1) + G * clamp(((f[i * 5 + 1] / R + 1) / 2 * G) | 0, 0, G - 1); id[i] = k; cnt[k + 1]++; }
      for (i = 0; i < G * G; i++) cnt[i + 1] += cnt[i]; O = cnt.slice();
      var bb = []; for (i = 0; i < G * G; i++) bb.push([9, 9, 9, -9, -9, -9]);
      for (i = 0; i < nt; i++) { k = O[id[i]]++ * 5; for (var j = 0; j < 5; j++) out[k + j] = u[i * 5 + j]; var b = bb[id[i]]; for (j = 0; j < 3; j++) { b[j] = Math.min(b[j], f[i * 5 + j]); b[j + 3] = Math.max(b[j + 3], f[i * 5 + j]); } }
      var P = [], N = [], X = [], n = 0; TREES.forEach(function (d, i) { if (small && !i) { lod.push(null); return; } var t = tree(d[0], d[1], d[2]); P.push(t.p); N.push(t.n); X.push(t.x); lod.push([n, t.count]); n += t.count; }); if (small) lod[0] = lod[1];
      function cat(q, w) { var o = new Float32Array(n * w), k = 0; q.forEach(function (x) { o.set(x, k); k += x.length; }); return buf(o); }
      var bp = cat(P, 3), bn = cat(N, 3), bx = cat(X, 1), tb = buf(out);
      for (i = 0; i < G * G; i++) {
        var c = cnt[i + 1] - cnt[i], o = cnt[i] * 20, q = bb[i]; if (!c) continue; var v = gl.createVertexArray(); gl.bindVertexArray(v); attr(A.aP, bp, 3); attr(A.aN, bn, 3); attr(A.aS, bx, 1);
        attr(A.iP, tb, 3, gl.FLOAT, 0, 20, o, 1); attr(A.iS, tb, 2, gl.UNSIGNED_BYTE, 1, 20, o + 12, 1); attr(A.iA, tb, 2, gl.UNSIGNED_BYTE, 1, 20, o + 14, 1); attr(A.iV, tb, 2, gl.UNSIGNED_SHORT, 0, 20, o + 16, 1, true);
        cells.push({ v: v, n: c, x: (q[0] + q[3]) / 2, y: (q[1] + q[4]) / 2, z: (q[2] + q[5]) / 2 + 0.03, r: Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]) / 2 + 0.07, w: 0 });
      }
    }
    function buildRest() {
      var i, j, A;
      // domy
      var h = house(), hd = []; J.houses.forEach(function (q) { var x = q[0] / K, y = q[1] / K; hd.push(x, y, hz(x, y), q[2], q[3]); });
      geo.house = { vao: gl.createVertexArray(), n: h.count, c: J.houses.length }; gl.bindVertexArray(geo.house.vao); A = progs.house.a; attr(A.aP, buf(h.p), 3); attr(A.aN, buf(h.n), 3); attr(A.aC, buf(h.x), 3); var hb = buf(new Float32Array(hd)); attr(A.iP, hb, 4, gl.FLOAT, 0, 20, 0, 1); attr(A.iK, hb, 1, gl.FLOAT, 0, 20, 16, 1);
      var ld = []; J.lamps.forEach(function (q) { ld.push(q[0] / K, q[1] / K, hz(q[0] / K, q[1] / K)); }); geo.lamp = { vao: gl.createVertexArray(), n: J.lamps.length }; gl.bindVertexArray(geo.lamp.vao); attr(progs.lamp.a.aP, buf(new Float32Array(ld)), 3);
      // wyciągi: słupy co ok. 170 m, lina po słupach, krzesełka jadą po linie
      var BX = [], LL = [];
      J.lifts.forEach(function (l, li) {
        var g = l.g, ax = g[0] / K, ay = g[1] / K, bx = g[2] / K, by = g[3] / K; if (l.lo > l.hi) return; var L = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(L / 0.17)), an = Math.atan2(by - ay, bx - ax), i, up = /platter/.test(l.k) ? 0.022 : 0.05, pt = [];
        for (i = 0; i <= n; i++) { var x = mix(ax, bx, i / n), y = mix(ay, by, i / n), z = hz(x, y); pt.push([x, y, z + up]); BX.push(x, y, z - 0.004, an, 0.006, 0.006, up + 0.004, 0); BX.push(x, y, z + up - 0.003, an, 0.006, 0.05, 0.005, 0); }
        BX.push(ax, ay, hz(ax, ay) - 0.004, an, 0.07, 0.05, 0.036, 1); BX.push(bx, by, hz(bx, by) - 0.004, an, 0.07, 0.05, 0.036, 1);
        var nx = -Math.sin(an) * 0.021, ny = Math.cos(an) * 0.021; [1, -1].forEach(function (s) { LL.push(pt.map(function (p) { return [p[0] + nx * s, p[1] + ny * s, p[2]]; })); });
        lifts.push({ i: li, pt: pt, nx: nx, ny: ny, an: an, L: L, c: Math.round(L / (/gondola/.test(l.k) ? 0.13 : 0.085)), k: l.k, up: up });
      });
      var nc = lifts.reduce(function (a, l) { return a + (/platter/.test(l.k) ? 0 : l.c * 2); }, 0); ns = BX.length / 8; nb = nc; DYN = new Float32Array(nb * 8);
      var bg = box(), bp = buf(bg.p), bn = buf(bg.n); boxes = buf(DYN, gl.ARRAY_BUFFER, true); A = progs.box.a;
      [['box', boxes], ['mast', buf(new Float32Array(BX))]].forEach(function (q) { geo[q[0]] = { vao: gl.createVertexArray(), n: bg.count }; gl.bindVertexArray(geo[q[0]].vao); attr(A.aP, bp, 3); attr(A.aN, bn, 3); attr(A.iP, q[1], 4, gl.FLOAT, 0, 32, 0, 1); attr(A.iD, q[1], 4, gl.FLOAT, 0, 32, 16, 1); });
      line('lifts', LL[0], LL.slice(1)); var by = {}, bk = {}; // trasy jednego koloru w jednym buforze: 5 rysowań zamiast 35
      J.runs.forEach(function (r) { (by[r.d] = by[r.d] || []).push(lift3(r.g, 0.005)); }); api.runs = Object.keys(by); api.runs.forEach(function (d) { line('runs-' + d, by[d][0], by[d].slice(1)); });
      J.bikes.forEach(function (r) { var c = r.c === 'black' ? 'black' : 'red'; (bk[c] = bk[c] || []).push(lift3(r.g, 0.007)); }); api.bikes = Object.keys(bk); api.bikes.forEach(function (c) { line('bikes-' + c, bk[c][0], bk[c].slice(1)); });
      // wiatr (kaze): smugi śniegu nad grzbietami
      var sd = 3, rnd = function () { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; api.winds = [];
      for (i = 0; i < (small ? 7 : 13); i++) { var wx = -2.9, wy = -2.2 + rnd() * 4.6, w = [], ph = rnd() * 6; for (j = 0; j < 90; j++) { var X = wx + j * 0.065, Y = wy + Math.sin(j * 0.09 + ph) * 0.12 + j * 0.006, zz = Math.hypot(X, Y) < R ? hz(X, Y) : 0.5; w.push([X, Y, zz + 0.17 + rnd() * 0.004]); } for (var kk = 0; kk < 5; kk++) for (j = 1; j < 89; j++) w[j][2] = (w[j - 1][2] + w[j][2] + w[j + 1][2]) / 3; line('wind' + i, w); api.winds.push({ off: rnd() * 9, sp: 0.75 + rnd() * 0.5 }); }
      gl.bindVertexArray(null);
    }
    function chairs(t) {
      var o = 0; lifts.forEach(function (l) {
        if (/platter/.test(l.k)) return; var i, s, n = l.pt.length - 1, g = /gondola/.test(l.k);
        for (s = -1; s <= 1; s += 2) for (i = 0; i < l.c; i++) {
          var u = ((i + 0.5) / l.c + t * 0.021 / l.L * 0.9) % 1; if (s < 0) u = 1 - u; var f = u * n, k = Math.min(f | 0, n - 1), b = f - k, p = l.pt[k], r = l.pt[k + 1];
          DYN[o++] = mix(p[0], r[0], b) + l.nx * s; DYN[o++] = mix(p[1], r[1], b) + l.ny * s; DYN[o++] = mix(p[2], r[2], b) - (g ? 0.026 : 0.019); DYN[o++] = l.an; DYN[o++] = g ? 0.014 : 0.006; DYN[o++] = g ? 0.012 : 0.018; DYN[o++] = g ? 0.018 : 0.010; DYN[o++] = g ? 1 : 0;
        }
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, boxes); gl.bufferData(gl.ARRAY_BUFFER, DYN, gl.STREAM_DRAW); // nowy bufor, bez czekania na poprzednią klatkę
    }

    /* ---------- klatka ---------- */
    function common(g) {
      gl.useProgram(g.p); var u = g.u; if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1f(u.uR, R); gl.uniform1f(u.uRise, st.rise); gl.uniform1f(u.uTime, st.time); gl.uniform1f(u.uWp, st.wipe); gl.uniform1f(u.uMap, st.map); gl.uniform2f(u.uWd, st.wd[0], st.wd[1]); gl.uniform3f(u.uEye, eye[0], eye[1], eye[2]);
      gl.uniform4f(u.uW, lw.A, lw.B, lw.C, lw.D); gl.uniform2f(u.uSL, lw.S, lw.L); gl.uniform3fv(u.uSun, lw.sun); gl.uniform3fv(u.uSky, lw.sky); gl.uniform1f(u.uExp, lw.exp); if (u.uSD) gl.uniform3fv(u.uSD, SDA); gl.uniform1f(u.uZk, J.ZX); return u;
    }
    api.stroke = function (name, o) {
      var g = geo[name]; if (!g) return; var u = progs.line.u, c = o.c, c2 = o.c2 || c, cut = o.cut || [0, 1e6], d = o.dash || [0, 0, 0];
      gl.uniform4fv(u.uC, c); gl.uniform4fv(u.uC2, c2); gl.uniform2f(u.uCut, cut[0], cut[1]); gl.uniform3f(u.uDash, d[0], d[1], d[2] || 0); gl.uniform1f(u.uWid, (o.w || 2) * dpr); gl.uniform1f(u.uLift, o.up || 0); gl.uniform1f(u.uSeason, o.season || 0); gl.uniform1f(u.uSpd, o.spd || 0); gl.uniform1f(u.uExt, c[3] < 1 || d[0] ? 0 : 0.5);
      var i0 = cut[0] > 0 ? Math.max(0, seg(g.U, g.n, cut[0]) - 1) : 0, i1 = cut[1] < g.L ? seg(g.U, g.n, cut[1]) : g.n; if (i1 <= i0) return; gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, i0 * 6, (i1 - i0) * 6);
    };
    function camera() {
      var a = dir(st.az, st.el), t = [st.tx, st.ty, st.tz]; eye = [t[0] + a[0] * st.dist, t[1] + a[1] * st.dist, t[2] + a[2] * st.dist];
      VP = mul(persp(st.fov, W / H, 0.08, 40, st.ox, st.oy), look(eye, t)); IVP = inv(VP);
    }
    api.setDay = function (a, b, t) {
      var x = DAY[a], y = DAY[b] || x; ['A', 'B', 'C', 'D', 'S', 'L', 'exp'].forEach(function (k) { lw[k] = mix(x[k], y[k], t); });
      for (var i = 0; i < 3; i++) { lw.sun[i] = mix(x.sun[i], y.sun[i], t); lw.sky[i] = mix(x.sky[i], y.sky[i], t); } loaded();
    };
    // pora dnia, której mapa światła jeszcze się nie pobrała, na chwilę świeci tą, która już jest
    function loaded() { ['B', 'C', 'D'].forEach(function (k) { if (!have[k] && lw[k]) { lw.A += lw[k] * 0.9; lw[k] = 0; } }); }
    api.setWall = function (a, b) { wall = [a, b]; };
    // kafle lasu w kadrze, od najbliższego
    function forest() {
      var u = common(progs.tree), m = VP, pl = [], i, k, s, a, b, c, d, l, px = H / (2 * Math.tan(st.fov * PI / 360)), q, t; gl.uniform1f(u.uH, 0.060 * 255 / 150);
      for (i = 0; i < 2; i++) for (s = -1; s <= 1; s += 2) { a = m[3] + s * m[i]; b = m[7] + s * m[4 + i]; c = m[11] + s * m[8 + i]; d = m[15] + s * m[12 + i]; l = Math.hypot(a, b, c); pl.push([a / l, b / l, c / l, d / l]); }
      for (i = 0; i < cells.length; i++) cells[i].w = m[3] * cells[i].x + m[7] * cells[i].y + m[11] * cells[i].z + m[15];
      cells.sort(function (x, y) { return x.w - y.w; }); api.nTri = 0;
      for (i = 0; i < cells.length; i++) {
        q = cells[i]; for (k = 0; k < 4; k++) if (pl[k][0] * q.x + pl[k][1] * q.y + pl[k][2] * q.z + pl[k][3] < -q.r) break; if (k < 4) continue;
        l = 0.06 * px / Math.max(0.2, q.w - q.r * 0.5); t = lod[l > 18 ? 0 : l > (small ? 9.5 : 7) ? 1 : 2]; api.nTri += t[1] / 3 * q.n; gl.bindVertexArray(q.v); gl.drawArraysInstanced(gl.TRIANGLES, t[0], t[1], q.n);
      }
    }
    api.sky = { a: [0.137, 0.278, 0.847], b: [0.184, 0.333, 0.886], ml: 0, mr: 0, top: 130 };
    api.render = function (draw) {
      if (!api.ready) return; camera();
      gl.depthMask(true); gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
      var u, i, y = api.sky;
      // najpierw to, co zasłania: śnieg pod lasem nie jest wtedy liczony na darmo
      gl.enable(gl.CULL_FACE); if (st.rise > 0.35) {
        forest(); gl.disable(gl.CULL_FACE); common(progs.house); gl.bindVertexArray(geo.house.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, geo.house.n, geo.house.c);
        chairs(st.time); common(progs.box); gl.bindVertexArray(geo.mast.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, geo.mast.n, ns); gl.bindVertexArray(geo.box.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, geo.box.n, nb); gl.enable(gl.CULL_FACE);
      }
      u = common(progs.ter); gl.uniform1f(u.uHW, HW); gl.uniform4f(u.uSc, api.sc[0], api.sc[1], api.sc[2], api.sc[3]); gl.uniform1f(u.uScS, api.sc[4]); ['P', 'Q', 'O'].forEach(function (k) { gl.uniform1i(u['t' + k], tex[k].u); });
      gl.uniform4f(u.uMeet, st.meet[0], st.meet[1], st.meet[2], st.meet[3]); gl.uniform4f(u.uPing, st.ping[0], st.ping[1], st.ping[2], st.ping[3]);
      gl.bindVertexArray(geo.ter.vao); gl.drawElements(gl.TRIANGLES, geo.ter.n, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE);
      u = common(progs.wall); gl.uniform3fv(u.uWallA, wall[0]); gl.uniform3fv(u.uWallB, wall[1]); gl.bindVertexArray(geo.wall.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, geo.wall.n);
      gl.useProgram(progs.bg.p); u = progs.bg.u; gl.uniform3fv(u.uA, y.a); gl.uniform3fv(u.uB, y.b); gl.uniform2f(u.uRes, W, H); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      // cień makiety pod spodem
      gl.useProgram(progs.sh.p); gl.uniformMatrix4fv(progs.sh.u.uVP, false, VP); gl.uniform1f(progs.sh.u.uZ, -0.08); gl.uniform4f(progs.sh.u.uC, api.shadow[0], api.shadow[1], api.shadow[2], api.shadow[3]); gl.bindVertexArray(geo.sh.vao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      u = common(progs.line); gl.uniform2f(u.uPx, W / 2, H / 2);
      if (st.rise > 0.7) api.stroke('lifts', { c: [0.05, 0.08, 0.16, 0.75 * sm(0.7, 1, st.rise)], w: 1.1 });
      if (draw) draw(api);
      if (st.wind > 0.01 && st.rise > 0.9) for (i = 0; i < api.winds.length; i++) { var w = api.winds[i], h = ((st.time * w.sp * 0.55 + w.off) % 9) - 1; api.stroke('wind' + i, { c: [1, 1, 1, 0.5 * st.wind], w: 1.6, cut: [h - 1.1, h], dash: [-1, 0, 0] }); }
      if (lw.L > 0.02) { u = common(progs.lamp); gl.uniform1f(u.uDpr, dpr); gl.bindVertexArray(geo.lamp.vao); gl.drawArrays(gl.POINTS, 0, geo.lamp.n); }
      // mgła w kolorze nieba pod menu i pod tekstem
      gl.disable(gl.DEPTH_TEST); if (y.ml < 0.004 && y.mr < 0.004) { i = Math.min(H, Math.ceil(y.top * dpr)); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, H - i, W, i); }
      gl.useProgram(progs.fog.p); u = progs.fog.u; gl.uniform3fv(u.uA, y.a); gl.uniform3fv(u.uB, y.b); gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uM, y.ml, y.mr); gl.uniform1f(u.uTop, y.top * dpr); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(null);
    };
    // jedna klatka na sucho ze wszystkim naraz: sterownik kompiluje, zanim ktoś zacznie przewijać
    api.warm = function () { var a = st.rise, b = lw.L; st.rise = 1; lw.L = 1; api.render(function (g) { api.runs.forEach(function (d) { g.stroke('runs-' + d, { c: [1, 1, 1, 0.01] }); }); }); st.rise = a; lw.L = b; };
    api.shadow = [0.03, 0.07, 0.3, 0.3];
    api.state = st;
    api.size = function (w, h, d) { dpr = d; W = Math.max(2, Math.round(w * d)); H = Math.max(2, Math.round(h * d)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } api.w = w; api.h = h; };
    /* świat -> ekran (px CSS); vis: czy nie zasłania go góra */
    api.project = function (x, y, z) {
      if (!VP) return null; var m = VP, w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= 0.05) return null;
      return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * api.w, y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * api.h, w: w };
    };
    api.seen = function (x, y, z) { for (var i = 1; i < 26; i++) { var t = i / 26 * 0.7, px = mix(x, eye[0], t), py = mix(y, eye[1], t), pz = mix(z, eye[2], t); if (Math.hypot(px, py) > R) break; if (hz(px, py) > pz + 0.004) return false; } return true; };
    /* ekran -> punkt na górze */
    api.pick = function (sx, sy) {
      if (!IVP) return null; var nx = sx / api.w * 2 - 1, ny = 1 - sy / api.h * 2, m = IVP;
      function un(z) { var w = m[3] * nx + m[7] * ny + m[11] * z + m[15]; return [(m[0] * nx + m[4] * ny + m[8] * z + m[12]) / w, (m[1] * nx + m[5] * ny + m[9] * z + m[13]) / w, (m[2] * nx + m[6] * ny + m[10] * z + m[14]) / w]; }
      var a = un(-1), b = un(1), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]), i, p = null; d = [d[0] / l, d[1] / l, d[2] / l];
      for (i = 0; i < 2600; i++) { var t = i * 0.01, x = a[0] + d[0] * t, y = a[1] + d[1] * t, z = a[2] + d[2] * t; if (Math.hypot(x, y) < R - 0.03 && z < hz(x, y)) { p = [x, y]; break; } }
      return p;
    };

    var dead = false; cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); dead = true; api.ready = false; if (opt.onLost) opt.onLost(); }, { once: true }); cv.addEventListener('webglcontextrestored', function () { if (opt.onBack) opt.onBack(); }, { once: true });
    var m = small ? '-m' : '', LM = { A: 's-a', B: 's-b', C: 's-c', D: 's-d', S: 's-s', L: 's-l' };
    prog('ter', V_TER, F_TER); prog('tree', V_TREE, F_VC); prog('house', V_HOUSE, F_HOUSE); prog('wall', V_WALL, F_WALL); prog('line', V_LINE, F_LINE); prog('box', V_BOX, F_VC); prog('lamp', V_LAMP, F_LAMP); prog('sh', V_SHADOW, F_SHADOW); prog('bg', V_FS, F_BG); prog('fog', V_FS, F_FOG); prog('copy', V_FS, F_COPY);
    var KP = gl.getExtension('KHR_parallel_shader_compile');
    function compiled() { return new Promise(function (ok) { (function f() { if (!KP || dead || Object.keys(progs).every(function (k) { return gl.getProgramParameter(progs[k].p, KP.COMPLETION_STATUS_KHR); })) ok(); else setTimeout(f, 16); })(); }); }
    api.load = Promise.all([fetch(base + 'gora.bin' + q).then(function (r) { if (!r.ok) throw new Error('gora.bin'); return r.arrayBuffer(); }).then(gunzip), image(LM.A + m + '.webp'), image(LM.S + m + '.webp'), image('stok' + m + '.webp'), image('os.webp'), image('las.webp'), compiled()]).then(function (r) {
      // po kawałku, z oddechem dla przeglądarki między kawałkami
      var TD, names = Object.keys(progs);
      function go(f) { return function () { if (dead) throw new Error('gl'); f(); return nap(); }; }
      return Promise.resolve().then(go(function () { names.forEach(link); api.sc = [0.8677, 1.0103, 1.0863, 0.8531, 1.0059, 1]; /* jasność map światła z eksport.py */ }))
        .then(go(function () { TD = parse(r[0]); })).then(go(function () { packed('P', r[1].width); packed('Q', r[2].width); put('A', r[1], true); }))
        .then(go(function () { put('S', r[2]); })).then(go(function () { put('M', r[3]); put('F', r[5], true); texture('O', r[4]); }))
        .then(go(buildTer)).then(go(function () { buildTrees(TD); })).then(go(buildRest)).then(go(function () { api.ready = true; api.warm(); })).then(function () { return api; });
    });
    /* reszta pór dnia dociąga się po starcie, każda w chwili, gdy nikt nie przewija */
    api.rest = function () {
      var calm = opt.calm || nap;
      function one(k, n) { return image(LM[k] + m + '.webp').then(function (i) { return calm().then(function () { if (!dead) put(k, i, true); }); }).catch(function () { if (n < 4 && !dead) return new Promise(function (ok) { setTimeout(ok, 1500 * (n + 1)); }).then(function () { return one(k, n + 1); }); }); }
      return Promise.all(['B', 'C', 'D', 'L'].map(function (k) { return one(k, 0); }));
    };
    api.DAY = DAY; api.R = function () { return R; };
    return api;
  };
})();
