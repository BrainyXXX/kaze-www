// widoczność słońc i nieba dla drzew: teren (siatka) + stożki drzew w siatce
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
static int N,T;static float *H,*P;static float S=3000,R=2720;static int *cell,*nxt;
#define GC 128
static float hz(float x,float y){float u=(x+S)/(2*S)*(N-1),v=(S-y)/(2*S)*(N-1);int i=u,j=v;if(i<0||j<0||i>=N-1||j>=N-1)return -1e9;float a=u-i,b=v-j;float*q=H+j*N+i;return (q[0]*(1-a)+q[1]*a)*(1-b)+(q[N]*(1-a)+q[N+1]*a)*b;}
static int hit(int self,float x,float y,float z,const float*d){ // krok 9 m przy drzewie, dalej 22 m
  float t=4;for(int s=0;s<420;s++){t+=t<260?7:22;float px=x+d[0]*t,py=y+d[1]*t,pz=z+d[2]*t;if(px*px+py*py>R*R)return 0;float h=hz(px,py);if(pz<h)return 1;if(pz>h+95){if(pz>2100)return 0;continue;}
   int cx=(px+S)/(2*S)*GC,cy=(py+S)/(2*S)*GC;for(int j=cy-1;j<=cy+1;j++)for(int i=cx-1;i<=cx+1;i++){if(i<0||j<0||i>=GC||j>=GC)continue;for(int k=cell[j*GC+i];k>=0;k=nxt[k]){if(k==self)continue;float*q=P+4*k;float dx=px-q[0],dy=py-q[1],f=(pz-q[2])/q[3];if(f<.08||f>1)continue;float r=.27*(1.05-f)*q[3];if(dx*dx+dy*dy<r*r)return 1;}}}
  return 0;}
int main(int c,char**v){N=atoi(v[1]);T=atoi(v[2]);H=malloc(4L*N*N);P=malloc(16L*T);float sd[12];FILE*f=fopen("w_in.bin","rb");if(!fread(H,4,N*N,f)||!fread(P,4,4*T,f)||!fread(sd,4,12,f))return 1;fclose(f);
 cell=malloc(4*GC*GC);nxt=malloc(4*T);for(int i=0;i<GC*GC;i++)cell[i]=-1;for(int k=0;k<T;k++){int cx=(P[4*k]+S)/(2*S)*GC,cy=(P[4*k+1]+S)/(2*S)*GC;nxt[k]=cell[cy*GC+cx];cell[cy*GC+cx]=k;}
 float*O=calloc(T,40);
 for(int k=0;k<T;k++){float*q=P+4*k;for(int e=0;e<2;e++){float fz=e?.86:.42,fr=e?.12:.27,z=q[2]+q[3]*fz,r=q[3]*fr;
   for(int s=0;s<4;s++){float*d=sd+3*s;float l=hypotf(d[0],d[1]),nx=-d[1]/l,ny=d[0]/l;float a=0;for(int j=-2;j<=2;j++){float o=j*.4*r;a+=!hit(k,q[0]+d[0]*r+nx*o,q[1]+d[1]*r+ny*o,z+d[2]*r,d);}O[10*k+2*s+e]=a/5;}
   float a=0,w=0;for(int i=0;i<24;i++){float u=(i+.5f)/24,ph=i*2.399963f,g=sqrtf(1-u*u);float d[3]={cosf(ph)*g,sinf(ph)*g,u};float cc=.35+.65*u;w+=cc;a+=cc*!hit(k,q[0]+d[0]*r,q[1]+d[1]*r,z+d[2]*r,d);}O[10*k+8+e]=a/w;}}
 f=fopen("w_out.bin","wb");fwrite(O,40,T,f);fclose(f);return 0;}
