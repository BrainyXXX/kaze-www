# Składa index.html i js/teksty.js z szablonu i tabeli tekstów: python3 _src/zbuduj.py [wersja]
import re,json,os,sys,time
os.chdir(os.path.dirname(os.path.abspath(__file__)));from teksty import T
L=['pl','en','cs','sk','de'];v=sys.argv[1] if len(sys.argv)>1 else time.strftime('%y%m%d%H%M')
def nb(s,l):
    s=re.sub(r'(\d) (min\b|Min\.|km/h|km\b|m\b|%)',lambda m:m[1]+'\u00a0'+m[2],s)
    s=re.sub(r'(\d+\.) (stycznia|January|ledna|januára|Januar)|(18) (stycznia|January)',lambda m:(m[1] or m[3])+'\u00a0'+(m[2] or m[4]),s)
    if l in('pl','cs','sk'):
        for _ in (0,1): s=re.sub(r'(^|[\s(„>\u00a0])([aiouwzkvsAIOUWZKVS]) ',lambda m:m[1]+m[2]+'\u00a0',s)
    return s
D={l:{k:nb(x[i],l) for k,x in T.items()} for i,l in enumerate(L)}
def form(n): return f'''<form class="join" data-join novalidate method="post" action="https://bragoholding.pl/kaze-api/zapis.php">
          <div class="join__row">
            <label class="sr" for="mail{n}" data-i18n="join_label">{{{{join_label}}}}</label>
            <input id="mail{n}" type="email" name="email" autocomplete="email" inputmode="email" required placeholder="{{{{join_ph}}}}" data-i18n-ph="join_ph">
            <input type="text" name="www" tabindex="-1" autocomplete="off" class="sr" aria-hidden="true">
            <button class="kz-btn join__b" type="submit" data-i18n="join_btn">{{{{join_btn}}}}</button>
          </div>
          <label class="join__consent"><input type="checkbox" name="zgoda" required><span data-i18n="join_consent">{{{{join_consent}}}}</span></label>
          <p class="join__msg" role="status" aria-live="polite"></p>
        </form>'''
h=open('szablon.html').read().replace('{{form1}}',form(1)).replace('{{form2}}',form(2)).replace('{{ikony}}',open('ikony.html').read()).replace('{{intro}}',open('intro.html').read()).replace('{{v}}',v)
def sub(m):
    k=m[1]
    if k not in D['pl']: raise SystemExit('brak tekstu '+k)
    return D['pl'][k].replace('\u00a0','&nbsp;')
h=re.sub(r'\{\{(\w+)\}\}',sub,h)
used=set(re.findall(r'data-i18n(?:-\w+)?="(\w+)"',h));js=open('../js/strona.js').read() if os.path.exists('../js/strona.js') else ''
for k in T:
    if k not in used and not re.search(r"['\"]%s['\"]"%re.escape(k),js): print('nieużywany:',k if k[-1]!='2' else '')
open('../index.html','w').write(h)
open('../js/teksty.js','w').write('/* Złożone przez _src/zbuduj.py z _src/teksty.py. Nie edytuj ręcznie. */\nwindow.KAZE_V='+json.dumps(v)+';window.KAZE_T='+json.dumps(D,ensure_ascii=False,separators=(',',':')).replace('},"','},\n"')+';\n')
print('ok',v,len(h))
