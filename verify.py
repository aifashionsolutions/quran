import json, re, urllib.request, sys
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36'}
def get(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30))
MARKS = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u06E5\u06E6\u06E7\u06E8\u06EA-\u06ED\u08F0-\u08FF\uFEFF\u200f\u200e]')
def skel(s):
    s = MARKS.sub('', s)
    s = s.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ٱ','ا').replace('ى','ي').replace('ة','ه')
    return re.sub(r'\s+','',s)
ORDER=[93,94,95,97,99,100,101,102,87,88,91,92,104,105,106,107,109,110,111,108,103,112,113,114]
bad=[]
for n in ORDER:
    a=get(f'https://api.alquran.cloud/v1/surah/{n}/quran-uthmani')['data']['ayahs']
    b=get(f'https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number={n}')['verses']
    if len(a)!=len(b): bad.append((n,'count',len(a),len(b))); continue
    for i,(x,y) in enumerate(zip(a,b)):
        t1=x['text']
        if i==0 and n not in (1,9):
            # remove basmala (with optional shadda variants)
            t1=re.sub(r'^بِّ?سْمِ\s*ٱللَّهِ\s*ٱلرَّحْمَٰنِ\s*ٱلرَّحِيمِ\s*','',t1)
        s1,s2=skel(t1),skel(y['text_uthmani'])
        if s1!=s2: bad.append((n,x['numberInSurah'],s1,s2))
print('skeleton mismatches:', len(bad))
for x in bad[:10]: print(x)
