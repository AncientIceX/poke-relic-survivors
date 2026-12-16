from pathlib import Path
import os,sys,re,subprocess,zipfile,xml.etree.ElementTree as ET

def require(value, label):
    if not value: raise SystemExit(label)

def check():
    root=ET.parse('AndroidManifest.xml').getroot()
    ns='{http://schemas.android.com/apk/res/android}'
    version=root.attrib[ns+'versionName'];code=root.attrib[ns+'versionCode']
    require(re.fullmatch(r'[0-9]+[.][0-9]+[.][0-9]+',version) and int(code)>520,'version invalid')
    html=Path('assets/www/index.html').read_text()
    for tag in ('title','h1'):
        match=re.search('<'+tag+'>(.*?)</'+tag+'>',html)
        require(match is not None and 'v'+version in match.group(1),'version mismatch')
    require('./assets/vs-game.js' in html,'wrong script')
    for token in 'bridges capture catalyst game history integrity mobile moves offers run team travel weather world'.split():
        require(Path('tools/check-'+token+'.cjs').is_file(),'missing test: '+token)
    assets=[p for p in Path('assets/www').rglob('*') if p.is_file()]
    require(len(assets)>=3892 and Path('res/drawable/ic_launcher.png').is_file(),'incomplete checkout: offline resources or icon missing')
    if len(sys.argv)>1:
        apk=Path(sys.argv[1]);bt=Path(os.environ['BT'])
        require(apk.name=='PokeSurvivors-v'+version+'.apk','filename mismatch')
        def out(tool,*args): return subprocess.check_output([str(bt/tool),*args,str(apk)],text=True)
        info=out('aapt','dump','badging').splitlines()[0]
        for name,v in [('name',root.attrib['package']),('versionCode',code),('versionName',version)]:
            require(name+"='"+v+"'" in info,'bad manifest: '+name)
        signed=out('apksigner','verify','--print-certs')
        cert=re.findall(r'(?im)^\s*Signer[^\n]*?certificate SHA-256 digest:\s*([a-f0-9:]{64,95})\s*$',signed)
        print('Signature checks:',len(cert),'certificate records')
        if not cert: print('apksigner labels:',[s.split(':',1)[0] for s in signed.splitlines()][:14])
        expected=os.environ['CERT'].strip().replace(':','').lower()
        require(re.fullmatch('[0-9a-f]{64}',expected) and {x.lower().replace(':','') for x in cert}=={expected},'signer mismatch')
        with zipfile.ZipFile(apk) as z:
            require(z.testzip() is None and 'classes.dex' in z.namelist(),'broken APK')
            for f in assets:require(z.read(f.as_posix())==f.read_bytes(),'asset mismatch: '+str(f))
    print(version)
if __name__=='__main__':check()
