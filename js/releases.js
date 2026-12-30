// Lógica pura da landing (D-46, R-183, R-184): sistema do visitante, arquivos por plataforma, versões e comandos de instalação.

/** Um tipo de arquivo por linha: plataforma, rótulo e como reconhecer o arquivo na release (os nomes mudam a cada versão, então vale o sufixo). */
export const KINDS = [
  { os: 'windows', id: 'exe', label: 'Instalador (.exe)', hint: 'Recomendado', test: /_x64-setup\.exe$/i },
  { os: 'windows', id: 'msi', label: 'Pacote MSI (.msi)', hint: 'Instalação gerenciada', test: /\.msi$/i },
  { os: 'mac', id: 'arm', label: 'Apple Silicon (.dmg)', hint: 'M1, M2, M3, M4', test: /_aarch64\.dmg$/i },
  { os: 'mac', id: 'intel', label: 'Intel (.dmg)', hint: 'Macs com processador Intel', test: /_x64\.dmg$/i },
  { os: 'linux', id: 'appimage', label: 'AppImage', hint: 'Qualquer distribuição', test: /\.AppImage$/i },
  { os: 'linux', id: 'deb', label: 'Debian e Ubuntu (.deb)', hint: '', test: /\.deb$/i },
  { os: 'linux', id: 'rpm', label: 'Fedora e openSUSE (.rpm)', hint: '', test: /\.rpm$/i },
];

export const OS_NAME = { windows: 'Windows', mac: 'macOS', linux: 'Linux' };

/** 'windows' | 'mac' | 'linux' | null a partir da string de plataforma ou do user agent. Celulares dão null. */
export function detectOs(platform = '') {
  const p = String(platform).toLowerCase();
  if (/android|iphone|ipad|ipod/.test(p)) return null;
  if (p.includes('win')) return 'windows';
  if (p.includes('mac')) return 'mac';
  if (p.includes('linux') || p.includes('x11') || p.includes('cros')) return 'linux';
  return null;
}

/** Arquivos de uma release, por tipo de KINDS, só os que existem. */
export function pickAssets(release) {
  const assets = release?.assets ?? [];
  return KINDS.map((k) => ({ ...k, asset: assets.find((a) => k.test.test(a.name)) })).filter((f) => f.asset);
}

export const versionOf = (release) => String(release?.tag_name ?? '').replace(/^v/i, '');

/** Compara "1.2.10" com "1.10.0"; ignora sufixo de prévia ("-beta.1"). Devolve -1, 0 ou 1. */
export function compareVersions(a, b) {
  const parts = (v) => String(v).replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** Releases publicadas, da mais nova para a mais velha; `latest` é a estável mais nova (ou a primeira, se só há prévias). */
export function splitReleases(list) {
  const pub = (list ?? []).filter((r) => !r.draft).sort((a, b) => compareVersions(versionOf(b), versionOf(a)));
  const latest = pub.find((r) => !r.prerelease) ?? pub[0] ?? null;
  return { latest, older: pub.filter((r) => r !== latest) };
}

/** Arquivo principal para o visitante: o instalador certo do sistema (e da arquitetura, no Mac). */
export function mainAsset(files, os, macArch = 'arm') {
  const id = os === 'mac' ? macArch : os === 'windows' ? 'exe' : os === 'linux' ? 'appimage' : null;
  return files.find((f) => f.id === id) ?? null;
}

/** Comando curto de instalação (R-183). */
export function installCommand(os, siteUrl) {
  const base = siteUrl.replace(/\/?$/, '/');
  if (os === 'windows') return `irm ${base}install.ps1 | iex`;
  return `curl -fsSL ${base}install.sh | bash`;
}
