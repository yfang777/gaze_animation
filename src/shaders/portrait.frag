// Appended to PA5/src/blinn_phong.glsl by the course renderer.
in vec3 P,N;
in vec2 uv;
in vec4 shadeCoord,vertexColor;
out vec4 pixel;
uniform sampler2D albedo,detail,gloss,shadow;
uniform vec3 eye,key;
uniform int pass,material,hasNormal,hasGloss,transparent;
uniform float moment;
uniform int anchorStudio;
uniform mat4 inverseCamera,studioReference;
float grain(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float softbar(float x,float center,float width,float softness){
    return 1.-smoothstep(width,width+softness,abs(x-center));
}
vec3 studio(vec2 p){
    // Defocused glass partitions and a bank of reflected ceiling lights.
    float window=exp(-3.*length((p-vec2(.22,.71))*vec2(1.1,.75)));
    vec3 c=mix(vec3(.080,.112,.143),vec3(.305,.395,.432),window+.16*p.y);
    float perspective=p.x+.025*p.y;
    c+=vec3(.045,.062,.067)*softbar(perspective,.156,.102,.047);
    c-=vec3(.035,.045,.050)*softbar(perspective,.297,.006,.012);
    c+=vec3(.095,.120,.115)*softbar(perspective,.315,.002,.014);
    c+=vec3(.025,.035,.042)*softbar(perspective,.804,.074,.036);
    c+=vec3(.050,.072,.081)*softbar(perspective,.897,.007,.014);
    c-=vec3(.033,.037,.040)*(1.-smoothstep(.18,.28,p.y+.04*p.x));
    return c+vec3((grain(gl_FragCoord.xy)-.5)*.006);
}
// Project a stationary studio wall into the lens that filmed the inspection.
vec2 wallUV(vec2 screen){
    vec4 nearPoint=inverseCamera*vec4(screen*2.-1.,-1.,1.);
    vec3 ray=nearPoint.xyz/nearPoint.w-eye;
    vec3 hit=eye+ray*((-3.6-eye.z)/ray.z);
    vec4 ref=studioReference*vec4(hit,1.);
    vec2 p=ref.xy/ref.w*.5+.5;
    // Extend the defocused wall texture beyond the original framing.
    return vec2(1.-abs(mod(p.x,2.)-1.),clamp(p.y,0.,1.));
}
float visibility(vec3 n){
    vec3 q=shadeCoord.xyz/shadeCoord.w*.5+.5;
    float bias=.00055+.00115*(1.-max(0.,dot(n,key))), sum=0.;
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
        float depth=texture(shadow,q.xy+vec2(x,y)*.00115).r;
        sum+=float(q.z-bias<=depth);
    }
    return mix(.35,1.,sum/9.);
}
vec3 mapped(vec3 n){
    if(hasNormal==0)return n;
    vec3 a=dFdx(P),b=dFdy(P);
    vec2 u=dFdx(uv),v=dFdy(uv);
    float det=u.x*v.y-u.y*v.x;
    if(abs(det)<1e-11)return n;
    vec3 tangent=(a*v.y-b*u.y)/det;
    tangent-=n*dot(n,tangent);
    if(dot(tangent,tangent)<1e-12)return n;
    tangent=normalize(tangent);
    vec3 bitangent=cross(n,tangent);
    if(dot(bitangent,(b*u.x-a*v.x)/det)<0.)bitangent=-bitangent;
    vec3 tex=texture(detail,uv).xyz*2.-1.;
    return normalize(n+.48*(tangent*tex.x-bitangent*tex.y));
}
void main(){
    if(pass==3){pixel=vertexColor;return;}
    if(pass==0){pixel=vec4(studio(anchorStudio!=0?wallUV(uv):uv),1.);return;}
    vec4 tex=texture(albedo,uv);
    float alpha=tex.a*vertexColor.a;
    if(transparent!=0 && alpha<(pass==1?.43:.025))discard;
    if(pass==1){pixel=vec4(1.);return;}
    vec3 n=mapped(normalize(N)), view=normalize(eye-P);
    if(material==3 && dot(n,view)<0.)n=-n;
    vec3 base=pow(max(tex.rgb,vec3(.001)),vec3(2.2));
    if(material==3)base*=.59;
    if(material==4)base=vec3(.015,.66,.94); // template LED carries its color on the vertices
    float shine=hasGloss!=0?texture(gloss,uv).r:.28;
    vec3 d=blinn_phong(vec3(0),base,vec3(0),35.,n,view,key);
    vec3 warm=vec3(1.20,1.11,1.02)*visibility(n);
    vec3 fill=normalize(vec3(.86,.32,.78));
    vec3 result=base*vec3(.41,.46,.53)+d*warm;
    result+=blinn_phong(vec3(0),base,vec3(0),30.,n,view,fill)*vec3(.29,.36,.46);
    float spec=material==2?.25:material==1?.055:material==3?.04:.065;
    result+=warm*blinn_phong(vec3(0),vec3(0),vec3(spec*(.35+1.2*shine)),
                            material==2?100.:44.,n,view,key);
    vec3 back=normalize(vec3(.62,.56,-.78));
    result+=vec3(.38,.59,.75)*(base*.78+.025)*pow(max(0.,dot(n,back)),2.5);
    if(material==2){
        float glint=pow(max(0.,dot(reflect(-view,n),normalize(vec3(-.32,.58,.85)))),160.);
        result+=vec3(.64,.83,.90)*glint;
    }
    if(material==4)result=base*(.8+.17*moment);
    if(material==5)result+=base*.25;
    float peak=max(result.r,max(result.g,result.b));
    if(peak>.63)result*=(.63+.37*(1.-exp(-((peak-.63)/.37))))/peak;
    pixel=vec4(pow(max(result,vec3(0)),vec3(1./2.2)),transparent!=0?alpha:1.);
}
