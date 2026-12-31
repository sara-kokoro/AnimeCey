"""Complète le projet Android généré par Capacitor avant cap sync. Aucun secret embarqué."""
from pathlib import Path
import re
import shutil
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ANDROID = ROOT / 'android'
APP = ANDROID / 'app'
NS = 'http://schemas.android.com/apk/res/android'
ET.register_namespace('android', NS)
A = lambda n: '{' + NS + '}' + n


def prepare(version):
    if not (APP / 'src/main/AndroidManifest.xml').exists():
        raise SystemExit('Exécute npx cap add android dans app/ avant ce script.')
    java = APP / 'src/main/java/online/magistream/app'
    java.mkdir(parents=True, exist_ok=True)
    for f in (ROOT / 'native').glob('*.java'):
        shutil.copy2(f, java / f.name)
    manifest = APP / 'src/main/AndroidManifest.xml'
    tree = ET.parse(manifest)
    doc = tree.getroot()
    for permission in ['android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS', 'android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_DATA_SYNC', 'android.permission.WAKE_LOCK']:
        if not any(n.get(A('name')) == permission for n in doc.findall('uses-permission')):
            ET.SubElement(doc, 'uses-permission', {A('name'): permission})
    application = doc.find('application')
    activity = application.find('activity')
    activity.set(A('name'), 'online.magistream.app.MainActivity')
    activity.set(A('exported'), 'true')
    application.set(A('usesCleartextTraffic'), 'false')
    for name, kind in [('online.magistream.app.DownloadService', 'download'), ('online.magistream.app.MagiFirebaseService', 'firebase')]:
        if any(n.get(A('name')) == name for n in application.findall('service')): continue
        attrs = {A('name'): name, A('exported'): 'false'}
        if kind == 'download': attrs[A('foregroundServiceType')] = 'dataSync'
        service = ET.SubElement(application, 'service', attrs)
        if kind == 'firebase':
            intent = ET.SubElement(service, 'intent-filter')
            ET.SubElement(intent, 'action', {A('name'): 'com.google.firebase.MESSAGING_EVENT'})
    # Icônes alternatives : alias de lancement indépendants, sans serveur.
    launcher = next((f for f in activity.findall('intent-filter') if any(n.get(A('name')) == 'android.intent.category.LAUNCHER' for n in f.findall('category'))), None)
    if launcher is not None: activity.remove(launcher)
    for name in ['default','maki','bouh','nuit']:
        alias_name = 'online.magistream.app.Icon' + name.capitalize()
        if any(n.get(A('name')) == alias_name for n in application.findall('activity-alias')): continue
        alias = ET.SubElement(application, 'activity-alias', {A('name'): alias_name, A('targetActivity'): 'online.magistream.app.MainActivity', A('exported'): 'true', A('enabled'): 'true' if name == 'default' else 'false', A('icon'): '@mipmap/ic_launcher' if name == 'default' else '@mipmap/icon_' + name, A('label'): 'MagiStream'})
        intent = ET.SubElement(alias, 'intent-filter')
        ET.SubElement(intent, 'action', {A('name'): 'android.intent.action.MAIN'})
        ET.SubElement(intent, 'category', {A('name'): 'android.intent.category.LAUNCHER'})
    tree.write(manifest, encoding='utf-8', xml_declaration=True)
    gradle = APP / 'build.gradle'
    text = gradle.read_text()
    text = re.sub(r'versionCode\s+\d+', f'versionCode {version}', text)
    text = re.sub(r'versionName\s+"[^"]+"', f'versionName "2027.{version}"', text)
    additions = """
// MagiStream: téléchargements, notifications Firebase et secours WorkManager.
dependencies {
    implementation 'androidx.work:work-runtime:2.10.1'
    implementation platform('com.google.firebase:firebase-bom:33.12.0')
    implementation 'com.google.firebase:firebase-messaging'
}
if (System.getenv('MAGI_KEYSTORE_FILE')) {
    android {
        signingConfigs {
            magi {
                storeFile file(System.getenv('MAGI_KEYSTORE_FILE'))
                storePassword System.getenv('MAGI_KEYSTORE_PASSWORD')
                keyAlias System.getenv('MAGI_KEY_ALIAS')
                keyPassword System.getenv('MAGI_KEY_PASSWORD')
            }
        }
        buildTypes { release { signingConfig signingConfigs.magi } }
    }
}
"""
    if '// MagiStream:' not in text: text += additions
    gradle.write_text(text)
    if (ROOT / 'google-services.json').exists(): shutil.copy2(ROOT / 'google-services.json', APP / 'google-services.json')
    # Default launcher icon is a local source, never an API fetch.
    logo = ROOT.parent / 'src/mobile/img/brand/mage.png'
    if logo.exists():
        try:
            from PIL import Image
        except ImportError:
            print('Icône conservée : installer Pillow pour fabriquer les tailles du nouveau logo.')
        else:
            image = Image.open(logo).convert('RGBA')
            for density, size in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
                folder = APP / f'src/main/res/mipmap-{density}'
                folder.mkdir(parents=True,exist_ok=True)
                for name in ['ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png']:
                    image.resize((size,size)).save(folder/name)
                for name in ['maki','bouh','nuit']:
                    source = ROOT / f'icons/{name}.png'
                    if source.exists(): Image.open(source).resize((size,size)).save(folder/f'icon_{name}.png')
    # Garantie : chaque icône déclarée dans le manifeste existe, même si Pillow ou le logo manquent.
    for name in ['maki', 'bouh', 'nuit']:
        if list((APP / 'src/main/res').glob(f'mipmap-*/icon_{name}.png')):
            continue
        source = ROOT / f'icons/{name}.png'
        if not source.exists():
            raise SystemExit(f'Icône source introuvable : {source}')
        folder = APP / 'src/main/res/mipmap-xxxhdpi'
        folder.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, folder / f'icon_{name}.png')
        print(f'icon_{name}.png copiée sans redimensionnement (logo ou Pillow indisponible).')
    print('Android préparé ; signature et Firebase utilisent uniquement les secrets de fabrication.')

if __name__ == '__main__': prepare(max(1, int(sys.argv[1]) if len(sys.argv)>1 else 1))
