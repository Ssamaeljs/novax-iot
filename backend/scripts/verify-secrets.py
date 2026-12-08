"""Read-only RNF-012 check. Never include secret values in its output."""
import hashlib
import json
import re
import subprocess
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/nonfunctional-verification'
OUT.mkdir(parents=True, exist_ok=True)

def git(*args):
    return subprocess.run(['git', *args], cwd=ROOT, capture_output=True, check=False).stdout.decode('utf-8', errors='replace')

tracked = set(git('ls-files', '-z').split('\0')) - {''}
working = set(git('ls-files', '--others', '--exclude-standard', '-z').split('\0')) - {''}
configs = [ROOT / '.env', ROOT / 'backend/.env', ROOT / 'examples/iot/esp32_mqtt/secrets.h']
secrets = {}
config_report = []
for path in configs:
    if not path.exists():
        continue
    rel = path.relative_to(ROOT).as_posix()
    text = path.read_text(encoding='utf-8', errors='replace')
    names = []
    for line in text.splitlines():
        match = re.search(r'(?:^|\b)([A-Z][A-Z0-9_]*(?:PASSWORD|PASS|TOKEN|SECRET|PRIVATE_KEY)[A-Z0-9_]*)(?:\[\])?\s*=\s*(.*)', line)
        if not match:
            continue
        key, value = match.groups()
        value = value.strip().rstrip(';').strip().strip('"\'')
        if len(value) < 8 or re.search(r'\$\{|change.me|replace|example|your_|<|>', value, re.I):
            continue
        secrets[value] = key
        names.append(key)
    config_report.append({'path': rel, 'ignored': bool(git('check-ignore', rel).strip()), 'tracked': rel in tracked, 'configured_secret_keys': sorted(names)})

patterns = {
    'private_key': re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'),
    'github_token': re.compile(r'\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{70,})\b'),
    'aws_access_key': re.compile(r'\bAKIA[A-Z0-9]{16}\b'),
    'slack_token': re.compile(r'\bxox[baprs]-[A-Za-z0-9-]{20,}\b'),
}
findings = []
scanned = 0
extensions = {'.js', '.cjs', '.mjs', '.ts', '.json', '.md', '.txt', '.yml', '.yaml', '.ps1', '.py', '.ino', '.h', '.html', '.css', '.sql', '.conf', '.example', '.env'}
for rel in sorted(tracked | working):
    if rel.startswith(('output/', 'tesis/')) or rel.endswith('package-lock.json'):
        continue
    path = ROOT / rel
    if not path.is_file() or path.stat().st_size > 4_000_000 or path.suffix not in extensions:
        continue
    scanned += 1
    content = path.read_text(encoding='utf-8', errors='replace')
    for value, key in secrets.items():
        if value in content:
            findings.append({'path': rel, 'rule': 'configured_secret', 'key': key, 'count': content.count(value)})
    for name, pattern in patterns.items():
        if pattern.search(content):
            findings.append({'path': rel, 'rule': name, 'count': len(pattern.findall(content))})

thesis = ROOT / 'tesis/JAHG_TFM_UNIR.docx'
document_parts = 0
with zipfile.ZipFile(thesis) as archive:
    for item in archive.namelist():
        if not item.endswith('.xml'):
            continue
        document_parts += 1
        content = archive.read(item).decode('utf-8', errors='replace')
        # Join Word text nodes so formatting cannot conceal a known secret.
        plain = re.sub('<[^>]+>', '', content)
        for value, key in secrets.items():
            if value in plain:
                findings.append({'path': 'tesis/JAHG_TFM_UNIR.docx:' + item, 'rule': 'configured_secret', 'key': key, 'count': plain.count(value)})
        for name, pattern in patterns.items():
            if pattern.search(plain):
                findings.append({'path': 'tesis/JAHG_TFM_UNIR.docx:' + item, 'rule': name, 'count': len(pattern.findall(plain))})

head_findings = []
for rel in ['.env.example', 'backend/.env.example', 'examples/iot/esp32_mqtt/secrets.example.h']:
    content = git('show', 'HEAD:' + rel)
    for value, key in secrets.items():
        if value in content:
            head_findings.append({'path': rel, 'revision': 'HEAD', 'key': key, 'rule': 'configured_secret'})
working_tree_clean = not findings and all(c['ignored'] and not c['tracked'] for c in config_report)
report = {
    'generated_at': datetime.now(timezone.utc).isoformat(),
    'status': 'PASS' if working_tree_clean and not head_findings else 'REVIEW_REQUIRED',
    'working_tree_status': 'PASS' if working_tree_clean else 'REVIEW_REQUIRED',
    'scope': 'Working-tree source/documentation and complete thesis XML; known configured secrets plus private-key/token patterns. Known configured secrets also checked against HEAD templates. Embedded images require separate visual review. Full deleted git history not inspected.',
    'source_files_scanned': scanned, 'thesis_xml_parts_scanned': document_parts,
    'thesis_sha256': hashlib.sha256(thesis.read_bytes()).hexdigest(),
    'local_configuration': config_report, 'findings': findings, 'head_findings': head_findings,
}
(OUT / 'secrets-scan.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
print(json.dumps(report, indent=2, ensure_ascii=False))
