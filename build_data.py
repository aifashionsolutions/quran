import json, re, urllib.request
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36'}
def get(u): return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30))
ORDER=[93,94,95,97,99,100,101,102,87,88,91,92,104,105,106,107,109,110,111]
MEMORIZED=[108,103,112,113,114]
MARKS=re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06E5-\u06E8\u06EA-\u06ED\u08F0-\u08FF\uFEFF\u200f\u200e]')
def skel(s):
    s=MARKS.sub('',s)
    s=s.replace('ءا','ا').replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ٱ','ا').replace('ى','ي').replace('ة','ه').replace('ء','')
    return re.sub(r'\s+','',s)
BASM=skel('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')
bad=[]; out={}
for n in ORDER+MEMORIZED:
    a=get(f'https://api.alquran.cloud/v1/surah/{n}/quran-uthmani')['data']
    b=get(f'https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number={n}')['verses']
    aa=a['ayahs']
    if len(aa)!=len(b): bad.append((n,'count',len(aa),len(b))); continue
    rows=[]
    for i,(x,y) in enumerate(zip(aa,b)):
        t=re.sub(r'\s+',' ',x['text']).strip()
        t2=y['text_uthmani'].strip()
        if i==0 and n not in (1,9):
            k=None
            for kk in range(1,len(t)+1):
                if skel(t[:kk])==BASM and skel(t[kk:])==skel(t2): k=kk; break
            if k is None: bad.append((n,'basmala',t[:50]))
            else: t=t[k:].strip()
        if skel(t)!=skel(t2): bad.append((n,x['numberInSurah'],skel(t)[:60],skel(t2)[:60]))
        rows.append({'n':x['numberInSurah'],'g':x['number'],'t':t})
    out[n]={'number':n,'name':a['name'],'ayahs':rows}
print('mismatches:',len(bad))
for x in bad[:10]: print(x)
json.dump(out, open('data/surahs.json','w'), ensure_ascii=False, separators=(',',':'))
print('surahs',len(out),'ayahs',sum(len(v['ayahs']) for v in out.values()),'bytes',len(open('data/surahs.json','rb').read()))
print(out[93]['name'],'|1|',out[93]['ayahs'][0]['t'])
print('|last|',out[111]['ayahs'][-1]['t'])
