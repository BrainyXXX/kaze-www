// drzemka w Web Workerze: karta w tle nie jest wtedy spowalniana do jednego ruchu na minutę
(function () {
  if (window.__kzSleep) return;
  const w = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' })));
  const P = new Map(); let i = 0; w.onmessage = (e) => { const f = P.get(e.data); P.delete(e.data); f && f(); };
  window.__kzSleep = (ms) => new Promise((ok) => { P.set(++i, ok); w.postMessage([i, ms]); });
})();
