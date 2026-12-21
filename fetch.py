import json, urllib.request, re, sys, time

UA = {'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'}
ORDER = [93,94,95,97,99,100,101,102,87,88,91,92,104,105,106,107,109,110,111]
MEMORIZED = [108,103,112,113,114]

def get(url):
    for i in range(4):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:
            print('retry', url, e, file=sys.stderr); time.sleep(2)
    raise SystemExit('failed '+url)

def norm(s):
    s = s.replace('\ufeff','').replace('\u200f','').replace('\u200e','')
    s = re.sub(r'\s+',' ', s).strip()
    return s

out = {}; mism = []
for n in ORDER + MEMORIZED:
    a = get(f'https://api.alquran.cloud/v1/surah/{n}/quran-uthmani')['data']
    b = get(f'https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number={n}')['verses']
    aa = a['ayahs']
    if len(aa) != len(b): mism.append((n,'count',len(aa),len(b)))
    rows=[]
    for i,(x,y) in enumerate(zip(aa,b)):
        t1 = norm(x['text']); t2 = norm(y['text_uthmani'])
        if i==0 and n not in (1,9):
            pre = norm('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')
            if t1.startswith(pre):
                t1 = t1[len(pre):].strip()
            else:
                mism.append((n,'basmala',t1[:70]))
        if t1 != t2:
            mism.append((n, x['numberInSurah'], t1, t2))
        rows.append({'n':x['numberInSurah'],'g':x['number'],'t':t1})
    out[n]={'number':n,'name':a['name'],'englishName':a['englishName'],'ayahs':rows}

json.dump(out, open('data/surahs.json','w'), ensure_ascii=False, indent=0)
print('surahs:', len(out), 'mismatches:', len(mism))
for m in mism[:15]: print(m)
print('sample name:', out[93]['name'], '| ayah1:', out[93]['ayahs'][0]['t'])
