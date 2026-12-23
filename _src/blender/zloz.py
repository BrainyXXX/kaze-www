# Nakłada prawdziwe ekrany (5 języków) na render telefonów i zapisuje WebP
import json,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
O='/home/claude/kaze-www/gora/';bg=cv2.imread('/home/claude/gora/tel-tlo.png');H,W=bg.shape[:2];m=cv2.imread('/home/claude/gora/tel-maska.png',0).astype(np.float32)/255;R=json.load(open('/home/claude/gora/tel-tlo.png.json'))
SW,SH=.715-.052,1.55-.052;w=780;h=round(w*SH/SW);bar=88
def screen(name,lang):
    im=Image.open(f'/home/claude/shots/a-{name}-{lang}.png').convert('RGB');S=Image.new('RGB',(w,h),im.getpixel((390,3)))
    if name=='trasa': S.paste((157,163,178),(0,0,w,bar+4))
    if name=='trasa':
        q=np.asarray(im).copy()
        for y in range(0,240):
            if (q[y,200:580].astype(int).sum(1)<150).mean()>.6: q[y]=q[y-4 if y>8 else 8]
        q[0:230,:4]=q[0:230,6:7];q[0:230,-4:]=q[0:230,-7:-6];im=Image.fromarray(q)
    S.paste(im.crop((0,0 if name=='trasa' else 2,780,min(1600,h-bar))),(0,bar));d=ImageDraw.Draw(S);f=ImageFont.truetype('/home/claude/kaze-app/assets/Kaze-SemiBold.ttf',32);c=(17,50,133)
    d.text((58,30),'9:41',font=f,fill=c);d.rounded_rectangle((w/2-118,22,w/2+118,88),33,fill=(5,6,10));d.rounded_rectangle((652,34,712,62),8,outline=c,width=3);d.rounded_rectangle((657,39,700,57),4,fill=c);d.rounded_rectangle((715,43,719,53),2,fill=c)
    return cv2.cvtColor(np.asarray(S),cv2.COLOR_RGB2BGR)
for lang in ['pl','en','cs','sk','de']:
    out=bg.astype(np.float32)
    for n,q in zip(['ekipa','trasa','plan','liga'],R):
        s=screen(n,lang);M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),np.float32([[a*W,b*H] for a,b in q]))
        k=(abs(q[1][0]-q[0][0])*W)/w;s=cv2.GaussianBlur(s,(0,0),max(.01,.42/k*.55));p=cv2.warpPerspective(s,M,(W,H),flags=cv2.INTER_AREA,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        x=[a*W for a,b in q];X=np.zeros((H,W),np.float32);X[:,max(0,int(min(x))-14):int(max(x))+14]=1
        # odcień światła zastanego: szkło w śniegu nie świeci na biało
        g=np.linspace(1.0,.93,H)[:,None,None]*np.array([1.0,.975,.965]);a=(m*X)[...,None];out=out*(1-a)+p*g*a
    Image.fromarray(cv2.cvtColor(np.clip(out,0,255).astype(np.uint8),cv2.COLOR_BGR2RGB)).crop((0,0,W,int(H*.88))).save(f'{O}telefony-{lang}.webp',quality=80,method=6)
