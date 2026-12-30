"""Share the calendar allowlist between the WebView and Android's headerless public GET policy."""
from pathlib import Path
import hashlib, json, re, subprocess, tempfile, zipfile
PATH=Path('smali/kr/jhch110398/onefolio/NetworkPolicy.smali')
FIXED=[
 'https://www.bls.gov/schedule/news_release/bls.ics',
 'https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics',
 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
 'https://www.eia.gov/petroleum/supply/weekly/schedule.php',
 'https://ir.eia.gov/ngs/schedule.html',
 'https://marketlight.ai/api/public/economic-calendar',
 'https://nfs.faireconomy.media/ff_calendar_thisweek.json',
 'https://earnings.beavern.com/ics/all.ics'
]
DAILY='https://api[.]nasdaq[.]com/api/calendar/earnings[?]date=20[0-9]{2}-(0[1-9]|1[012])-(0[1-9]|[12][0-9]|3[01])'
RULE='(?:'+'|'.join(x.replace('.','[.]') for x in FIXED)+'|'+DAILY+')'
def policy(src):
    anchor='    const-string v0, "https://news[.]google[.]com/rss/'
    if src.count(anchor)!=1 or not all(t in src for t in ('validateRequest145(', '->allowedHeader(', '->publicRead145(', 'Invalid public data request')):
        raise ValueError("Unexpected base network policy")
    return src.replace(anchor,f'''    const-string v0, "{RULE}"

    invoke-virtual {{p0, v0}}, Ljava/lang/String;->matches(Ljava/lang/String;)Z

    move-result v0

    if-nez v0, :cond_0

'''+anchor)
def native(apk,tool):
    apk=Path(apk).resolve()
    tool=Path(tool).resolve()
    if hashlib.sha256(tool.read_bytes()).hexdigest()!='56d59c524fc764263ba8d345754d8daf55b1887818b15cd3b594f555d249e2db':
        raise ValueError("Supply Apktool 2.11.1")
    with tempfile.TemporaryDirectory(prefix='onefolio1512-') as d:
        app=Path(d)/'work'
        out=Path(d)/'built.apk'
        def run(*args):
            subprocess.run(['java','-jar',str(tool),*map(str,args)],cwd=d,check=True)
        run('d','-r','--no-assets',apk,'-o',app)
        f=app/PATH
        f.write_text(policy(f.read_text()))
        run('b',app,'-o',out)
        with zipfile.ZipFile(out) as z:
            dex=z.read('classes.dex')
        if not dex.startswith(b'dex\n') or not all(p.encode() in dex for p in (RULE,'validateRequest145','publicRead145')):
            raise ValueError('Unexpected Android build')
        return dex
