import OpenEXR,numpy as np
def read(p):
    with OpenEXR.File(p) as f:
        c=f.channels();k=list(c)[0];a=c[k].pixels
        if a.ndim==2: a=np.dstack([c[q].pixels for q in 'RGBA'])
        return a.astype(np.float32)
