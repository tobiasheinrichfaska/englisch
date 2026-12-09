import subprocess,sys
M=[
("src/logic/stunde/aenderung.ts","if (neu.vorgelesen && festerLeser(u, u.karte) !== undefined && weg(String(u.karte))) neu","if (false) neu"),
("src/logic/stunde/aufgaben.ts","""  if (!u.zuhoeren) return nein('„Erst zuhören“ ist bei dieser Übung aus.');
  if (u.karte >= u.karten) return nein('Die Übung ist schon geschafft.');""","""  if (!u.zuhoeren) return nein('„Erst zuhören“ ist bei dieser Übung aus.');"""),
("src/logic/stunde/nachrichten.ts","if (!ganzeZahl(x.rundeAb, 0, karten)) return 'Runde der Übung ungültig.';",""),
("src/logic/stunde/verbindung.ts","return felder === 4 ? { t: 'hallo'","return true ? { t: 'hallo'"),
("src/logic/stunde/verbindung.ts","o.t === 'zeit' && felder === 3 &&","o.t === 'zeit' &&"),
("src/logic/stunde/wieder.ts","!hier.some((h) => gleicherName(g, h) || h.startsWith(`${g} (`))","!hier.some((h) => gleicherName(g, h))"),
("src/logic/stunde/wieder.ts","|| gespeichert.some((g) => gleicherName(g, h))) return h",") return h"),
("src/logic/stunde/wieder.ts","name = 'Lehrergerät';","name = 'iPad 1';"),
("src/logic/stunde/wieder.ts","Math.min(Number.MAX_SAFE_INTEGER, stand.version + VERSION_SPRUNG)","stand.version + VERSION_SPRUNG"),
]
for f,a,b in M:
    s=open(f).read()
    if a not in s: print("NOMATCH",f,a[:40]); continue
    open(f,'w').write(s.replace(a,b,1))
    r=subprocess.run("npx vitest run tests/logic/stunde 2>&1 | grep -E 'Tests |FAIL' | head -3",shell=True,capture_output=True,text=True)
    print(f,a[:40].replace("\n"," "),"=>",r.stdout.strip().replace("\n"," | "))
    open(f,'w').write(s)
