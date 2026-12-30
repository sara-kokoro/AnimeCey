#!/usr/bin/env python3
"""Prépare le projet Android généré par `npx cap add android` (lancé depuis le dossier app/).

  1. copie le plugin natif (téléchargements en arrière-plan) et MainActivity ;
  2. ajoute les permissions et le service dans AndroidManifest.xml ;
  3. remplace l'icône par celle du site ;
  4. règle le numéro de version (argument : numéro de build).
"""
import os
import pathlib
import re
import shutil
import subprocess
import sys

build = sys.argv[1] if len(sys.argv) > 1 else "1"
root = pathlib.Path(__file__).resolve().parent.parent
android = root / "android"
java_dir = android / "app/src/main/java/online/magistream/app"
manifest = android / "app/src/main/AndroidManifest.xml"
res = android / "app/src/main/res"
gradle = android / "app/build.gradle"

# 1. Code natif
java_dir.mkdir(parents=True, exist_ok=True)
for f in (root / "native").glob("*.java"):
    shutil.copy(f, java_dir / f.name)

# 2. Manifeste
xml = manifest.read_text(encoding="utf-8")
perms = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_DATA_SYNC",
    "android.permission.WAKE_LOCK",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
    "android.permission.ACCESS_NETWORK_STATE",
]
add = "".join(f'    <uses-permission android:name="{p}" />\n' for p in perms if p not in xml)
xml = xml.replace("<application", add + "    <application", 1) if add else xml
if "DownloadService" not in xml:
    service = '        <service android:name=".DownloadService" android:exported="false" android:foregroundServiceType="dataSync" />\n    '
    xml = xml.replace("</application>", service + "</application>", 1)
# Aucun lien magi-stream.online n'est capté par l'app : ils s'ouvrent dans le navigateur ou l'app choisie par l'utilisateur.
# (retire un éventuel filtre déjà présent dans un manifeste existant)
xml = re.sub(r'\s*<intent-filter android:autoVerify="true">(?:(?!</intent-filter>).)*?go\.magi-stream\.online(?:(?!</intent-filter>).)*?</intent-filter>', "", xml, flags=re.S)
# Notifications Firebase (FCM)
if "MagiFirebaseService" not in xml:
    fcm = (
        '        <service android:name=".MagiFirebaseService" android:exported="false">\n'
        '            <intent-filter>\n'
        '                <action android:name="com.google.firebase.MESSAGING_EVENT" />\n'
        '            </intent-filter>\n'
        '        </service>\n    '
    )
    xml = xml.replace("</application>", fcm + "</application>", 1)
manifest.write_text(xml, encoding="utf-8")

# 3. Icône (anciennes icônes carrées sur toutes les versions d'Android)
icon = root.parent / "public/icon-512.png"
if icon.exists():
    shutil.rmtree(res / "mipmap-anydpi-v26", ignore_errors=True)
    sizes = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for dens, px in sizes.items():
        d = res / f"mipmap-{dens}"
        d.mkdir(parents=True, exist_ok=True)
        for name in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
            subprocess.run(["convert", str(icon), "-resize", f"{px}x{px}", str(d / name)], check=True)

# 3b. Icône de notification : le « M » en blanc sur fond transparent (Android n'accepte que du monochrome)
if icon.exists():
    for dens, px in {"mdpi": 24, "hdpi": 36, "xhdpi": 48, "xxhdpi": 72, "xxxhdpi": 96}.items():
        d = res / f"drawable-{dens}"
        d.mkdir(parents=True, exist_ok=True)
        mask = d / "_mask.png"
        subprocess.run(["convert", str(icon), "-alpha", "off", "-colorspace", "Gray", "-level", "20%,50%",
                        "-resize", f"{px}x{px}", str(mask)], check=True)
        subprocess.run(["convert", "-size", f"{px}x{px}", "xc:white", str(mask), "-alpha", "off",
                        "-compose", "CopyOpacity", "-composite", str(d / "ic_stat_magi.png")], check=True)
        mask.unlink()

# 3c. WorkManager (vérification périodique des notifications du bot)
g = gradle.read_text(encoding="utf-8")
if "androidx.work:work-runtime" not in g:
    g = re.sub(r"dependencies\s*\{", 'dependencies {\n    implementation "androidx.work:work-runtime:2.9.1"', g, count=1)
    gradle.write_text(g, encoding="utf-8")

# 3c-bis. Firebase Cloud Messaging : dépendance + google-services.json (téléchargé depuis la console Firebase).
# Le modèle Capacitor applique déjà le plugin « google-services » si le fichier est présent dans android/app/.
g = gradle.read_text(encoding="utf-8")
if "firebase-messaging" not in g:
    g = re.sub(r"dependencies\s*\{", 'dependencies {\n    implementation "com.google.firebase:firebase-messaging:24.1.2"', g, count=1)
    gradle.write_text(g, encoding="utf-8")
gs = root / "google-services.json"
if gs.exists():
    shutil.copy(gs, android / "app/google-services.json")
    print("Firebase : google-services.json copié, notifications FCM activées.")
else:
    print("ATTENTION : app/google-services.json introuvable, notifications Firebase désactivées (la vérification périodique reste active).")

# 3d. Signature : clé de production lue dans les variables d'environnement (secrets GitHub, voir app/SIGNATURE.md).
# La même clé doit servir à chaque construction : sinon Android refuse d'installer l'APK par-dessus l'ancienne version.
g = gradle.read_text(encoding="utf-8")
if not os.environ.get("MAGI_KEYSTORE_FILE"):
    sys.exit("ERREUR : MAGI_KEYSTORE_FILE absente. La clé de signature vient des secrets GitHub (voir app/SIGNATURE.md).")
if "magiSigning" not in g:
    block = (
        "android {\n    // magiSigning\n    signingConfigs {\n        release {\n"
        '            storeFile file(System.getenv("MAGI_KEYSTORE_FILE"))\n'
        '            storePassword System.getenv("MAGI_KEYSTORE_PASSWORD")\n'
        '            keyAlias System.getenv("MAGI_KEY_ALIAS")\n'
        '            keyPassword System.getenv("MAGI_KEY_PASSWORD")\n'
        "        }\n    }\n    lint {\n        checkReleaseBuilds false\n        abortOnError false\n    }\n"
    )
    g = re.sub(r"android\s*\{\s*\n", lambda m: block, g, count=1)
    g, n = re.subn(r"(buildTypes\s*\{\s*release\s*\{)", r"\1\n            signingConfig signingConfigs.release", g, count=1)
    if n == 0:
        sys.exit("ERREUR : bloc buildTypes / release introuvable dans app/build.gradle.")
    gradle.write_text(g, encoding="utf-8")
print("Signature : clé de production appliquée.")

# 3e. Icônes alternatives (plan Pro) : src/mobile/img/icons/<nom>.png devient un alias de lanceur « .Icon<Nom> ».
# Sans fichier dans app/icons/, rien n'est ajouté. Le nom doit rester en phase avec MainActivity.setAppIcon.
ALT_ICONS = ["maki", "bouh", "nuit"]
icons_dir = root.parent / "src" / "mobile" / "img" / "icons"
alts = [n for n in ALT_ICONS if (icons_dir / f"{n}.png").exists()]
if alts:
    dens_px = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for n in alts:
        for dens, px in dens_px.items():
            d = res / f"mipmap-{dens}"
            d.mkdir(parents=True, exist_ok=True)
            for name in (f"ic_launcher_{n}.png", f"ic_launcher_{n}_round.png"):
                subprocess.run(["convert", str(icons_dir / f"{n}.png"), "-resize", f"{px}x{px}", str(d / name)], check=True)
    xml = manifest.read_text(encoding="utf-8")
    if ".IconDefault" not in xml:
        def launcher_alias(name, mipmap, enabled):
            return (
                f'        <activity-alias android:name=".Icon{name}" android:targetActivity=".MainActivity" '
                f'android:enabled="{"true" if enabled else "false"}" android:exported="true" '
                f'android:icon="@mipmap/{mipmap}" android:roundIcon="@mipmap/{mipmap}_round" android:label="@string/app_name">\n'
                '            <intent-filter>\n'
                '                <action android:name="android.intent.action.MAIN" />\n'
                '                <category android:name="android.intent.category.LAUNCHER" />\n'
                '            </intent-filter>\n'
                '        </activity-alias>\n'
            )
        main = next((m for m in re.finditer(r"<activity\b.*?</activity>", xml, re.S) if 'android:name=".MainActivity"' in m.group(0)), None)
        if main is None:
            sys.exit("ERREUR : MainActivity introuvable dans AndroidManifest.xml.")
        cleaned = re.sub(r"\s*<intent-filter>(?:(?!</intent-filter>).)*?android\.intent\.category\.LAUNCHER(?:(?!</intent-filter>).)*?</intent-filter>", "", main.group(0), flags=re.S)
        xml = xml[: main.start()] + cleaned + xml[main.end():]
        aliases = launcher_alias("Default", "ic_launcher", True) + "".join(launcher_alias(n.capitalize(), f"ic_launcher_{n}", False) for n in alts)
        xml = xml.replace("</application>", aliases + "    </application>", 1)
        manifest.write_text(xml, encoding="utf-8")
    print("Icônes alternatives :", ", ".join(alts))
else:
    print("Icônes alternatives : aucune (dépose maki.png, bouh.png, nuit.png dans src/mobile/img/icons/).")

# 4. Version
g = gradle.read_text(encoding="utf-8")
g = re.sub(r"versionCode\s+\d+", f"versionCode {int(build)}", g, count=1)
g = re.sub(r'versionName\s+"[^"]*"', f'versionName "1.0.{int(build)}"', g, count=1)
gradle.write_text(g, encoding="utf-8")
print("Projet Android prêt.")
