"""Auditoria estatica do prototipo: links locais (href/src) que nao existem e destinos que ainda caem no stub.
Uso (na pasta do prototipo): python3 -I tools/auditar.py .   |   Nao abre navegador; confere so arquivos."""
import re,sys,pathlib,collections
root=pathlib.Path(sys.argv[1]); bad=[]; stubs=collections.Counter(); n=0
pages=[p for p in root.rglob("index.html") if ".playwright" not in str(p) and "capturas" not in str(p)]+[root/"stub.html"]
for p in pages:
    t=p.read_text(encoding="utf-8"); n+=1
    for h in re.findall(r'(?:href|src)="([^"#?]+)(?:[#?][^"]*)?"',t):
        if re.match(r"(https?:|mailto:|tel:|data:|javascript:)",h): continue
        d=(p.parent/h).resolve()
        if d.is_dir(): d=d/"index.html"
        if not d.exists(): bad.append((str(p.relative_to(root)),h))
    for u in re.findall(r'stub\.html\?u=(/[^"&]+)',t): stubs[u]+=1
print(n,"paginas |",len(bad),"links locais quebrados")
for b in sorted(set(bad))[:15]: print("  ",b)
print("destinos que ainda caem no stub:",dict(stubs))
