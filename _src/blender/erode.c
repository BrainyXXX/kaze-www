// kropelkowa erozja wodna na siatce float NxN (metry), stdin/out pliki
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
static float *H;static int N;static unsigned s=7;static float rf(){s^=s<<13;s^=s>>17;s^=s<<5;return (s&0xffffff)/16777216.f;}
int main(int c,char**v){N=atoi(v[2]);int D=atoi(v[3]);float cell=atof(v[4]);H=malloc(4L*N*N);FILE*f=fopen(v[1],"rb");if(fread(H,4,N*N,f)!=N*N)return 1;fclose(f);
#define A(x,y) H[(y)*N+(x)]
 for(int d=0;d<D;d++){float x=rf()*(N-3)+1,y=rf()*(N-3)+1,dx=0,dy=0,sp=1,w=1,sed=0;
  for(int i=0;i<90;i++){int X=x,Y=y;float u=x-X,t=y-Y;float a=A(X,Y),b=A(X+1,Y),e=A(X,Y+1),g=A(X+1,Y+1);
   float gx=(b-a)*(1-t)+(g-e)*t,gy=(e-a)*(1-u)+(g-b)*u,h=a*(1-u)*(1-t)+b*u*(1-t)+e*(1-u)*t+g*u*t;
   dx=dx*.35f-gx*.65f;dy=dy*.35f-gy*.65f;float l=sqrtf(dx*dx+dy*dy);if(l<1e-5)break;dx/=l;dy/=l;x+=dx;y+=dy;
   if(x<1||y<1||x>=N-2||y>=N-2)break;int X2=x,Y2=y;float u2=x-X2,t2=y-Y2;
   float h2=A(X2,Y2)*(1-u2)*(1-t2)+A(X2+1,Y2)*u2*(1-t2)+A(X2,Y2+1)*(1-u2)*t2+A(X2+1,Y2+1)*u2*t2;
   float dh=h2-h;float cap=fmaxf(-dh/cell,.02f)*sp*w*4.f;
   if(sed>cap||dh>0){float dep=dh>0?fminf(dh,sed):(sed-cap)*.12f;sed-=dep;A(X,Y)+=dep*(1-u)*(1-t);A(X+1,Y)+=dep*u*(1-t);A(X,Y+1)+=dep*(1-u)*t;A(X+1,Y+1)+=dep*u*t;}
   else{float er=fminf((cap-sed)*.22f,-dh);for(int j=-2;j<=2;j++)for(int k=-2;k<=2;k++){int p=X+k,q=Y+j;if(p<0||q<0||p>=N||q>=N)continue;float m=fmaxf(0,2.6f-sqrtf(k*k+j*j));A(p,q)-=er*m/22.f;}sed+=er;}
   sp=sqrtf(fmaxf(0,sp*sp-dh*.12f));if(sp>6)sp=6;w*=.985f;}}
 f=fopen(v[1],"wb");fwrite(H,4,N*N,f);fclose(f);return 0;}
