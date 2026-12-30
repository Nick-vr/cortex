import { DoubleSide } from "three";

// View-space studio strips. Fresnel-weighted edges and a second displaced
// reflection approximate the rear interface without an offscreen render pass.
const vertex = `
varying vec3 vN, vP;
void main(){
 vP=position;
 vN=normalize(normalMatrix*normal);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment = `
varying vec3 vN,vP;
float strip(float x,float w){return exp(-abs(x)/w);}
void main(){
 vec3 n=normalize(vN);
 vec3 r=reflect(vec3(0.,0.,-1.),n);
 float f=pow(1.-abs(n.z),2.);
 #ifdef DISC
 vec2 p=vP.xz/93.;
 float edge=length(p);
 float a=atan(p.x,p.y);
 
 float u=a+r.x*.24;
 float rim=strip(edge-.967,.009)+strip(edge-.999,.014);
 float studio=strip(u-.38,.14)+.82*strip(u+1.25,.17)+.52*strip(u-2.55,.18);
 float band=strip(p.x+.34*p.y+.4+r.x,.28);
 float light=.036+.15*band+.045*pow(edge,4.)+f*.08;
 light+=.18*rim+.12*strip(edge-.925,.009);
 if(abs(vP.y)<4.7)light=.08+1.47*studio+.14*rim+.23*strip(abs(vP.y)-3.4,.72);
 light+=1.1*studio*pow(edge,6.)+.12*strip(p.x-.18+r.y,.33);
 vec3 col=vec3(1.,.51,.055)*light+vec3(.18,.32,.5)*pow(light*.7,3.);
 float opacity=clamp(.36+.51*light+.35*rim,.0,1.);
 #else
 vec2 p=vP.xy/vec2(68.,170.);
 vec2 d=1.-abs(p);
 float rim=strip(d.x,.033)+strip(d.y,.016);
 float refraction=strip(d.x-.063,.017)+strip(d.y-.027,.008);
 float studio=strip(p.y-.38+.18*p.x+r.y,.18)+strip(p.y+.82+.16*p.x,.14);
 float light=.105+.16*studio+.115*strip(p.x+.5+r.x,.42)+.085*p.y;
 light+=rim*(.27+studio)+.2*refraction;
 if(abs(vP.z)<3.6)light=.12+.84*studio+.2*strip(r.x+.5,.2)+.18*rim;
 light+=.75*pow(abs(p.y),12.)*strip(p.x+.65,.7);
 vec3 col=vec3(.32,.79,.91)*light+vec3(.42,.15,.10)*light*light;
 float opacity=clamp(.42+light*.43+rim*.3,0.,1.);
 #endif
 gl_FragColor=vec4(col,opacity);
}`;
export function Glass({ disc = false }: { disc?: boolean }) {
  return (
    <shaderMaterial
      transparent
      depthWrite={false}
      side={DoubleSide}
      defines={disc ? { DISC: 1 } : {}}
      vertexShader={vertex}
      fragmentShader={fragment}
    />
  );
}
