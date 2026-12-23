export const STATUS_META = {
    queued: { label: 'Queued', icon: 'clock', tone: 'warning' },
    active: { label: 'Downloading', icon: 'arrow-down-circle', tone: 'accent' },
    paused: { label: 'Paused', icon: 'pause', tone: 'neutral' },
    completed: { label: 'Completed', icon: 'check-circle', tone: 'success' },
    failed: { label: 'Failed', icon: 'alert-circle', tone: 'error' },
    canceled: { label: 'Canceled', icon: 'x-circle', tone: 'neutral' },
};

export function esc(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

export function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / Math.pow(1024, i);
    return `${value.toFixed(i === 0 ? 0 : value >= 100 ? 0 : 1)} ${units[i]}`;
}

export function formatSpeed(bytesPerSecond) {
    if (!bytesPerSecond || bytesPerSecond <= 0) return '0 B/s';
    return `${formatBytes(bytesPerSecond)}/s`;
}

export function formatETA(seconds) {
    if (seconds == null || seconds < 0 || !Number.isFinite(seconds)) return '—';
    if (seconds < 60) return `${Math.ceil(seconds)}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.ceil(seconds % 60)}s`;
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export function parseTime(value) {
    if (!value) return 0;
    const date = new Date(value);
    const ms = date.getTime();
    return Number.isFinite(ms) ? ms : 0;
}

export function formatRelativeTime(value) {
    const ms = parseTime(value);
    if (!ms) return '';
    const seconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (seconds < 45) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d ago`;
    return new Date(ms).toLocaleDateString();
}

export function percent(d) {
    if (!d.totalSize || d.totalSize <= 0) return 0;
    return Math.min(100, Math.max(0, (d.downloaded / d.totalSize) * 100));
}

export function hostFromUrl(rawUrl) {
    try {
        const url = new URL(rawUrl);
        return url.hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
}

const FILE_TYPES = [
    { pattern: /\.(iso|img|dmg)$/i, label: 'Disk image', icon: 'disc', category: 'disk' },
    { pattern: /\.(zip|rar|7z|tar|gz|bz2|xz|tgz)$/i, label: 'Archive', icon: 'file-archive', category: 'archive' },
    { pattern: /\.(mp4|mkv|mov|avi|webm|m4v|flv|wmv)$/i, label: 'Video', icon: 'file-video', category: 'video' },
    { pattern: /\.(mp3|wav|flac|aac|ogg|m4a|opus)$/i, label: 'Audio', icon: 'file-audio', category: 'audio' },
    { pattern: /\.(png|jpe?g|gif|webp|svg|bmp|ico|heic|tiff?)$/i, label: 'Image', icon: 'file-image', category: 'image' },
    { pattern: /\.(pdf|docx?|xlsx?|pptx?|txt|md|rtf|odt|csv)$/i, label: 'Document', icon: 'file-text', category: 'document' },
    { pattern: /\.(js|mjs|ts|tsx|jsx|json|html?|css|scss|py|go|rs|c|cpp|h|java|sh|yaml|yml|toml|xml)$/i, label: 'Code', icon: 'file-code', category: 'code' },
    { pattern: /\.(exe|msi|appimage|deb|rpm|apk)$/i, label: 'Application', icon: 'file', category: 'executable' },
];

export function fileTypeInfo(nameOrUrl) {
    let name = String(nameOrUrl || '');
    try {
        const url = new URL(name);
        name = decodeURIComponent(url.pathname.split('/').pop() || '');
    } catch {
        // Not a URL; treat the value as a filename.
    }
    for (const type of FILE_TYPES) {
        if (type.pattern.test(name)) return type;
    }
    return { label: 'File', icon: 'file', category: 'default' };
}

export function statusOrder(status) {
    return { active: 0, queued: 1, paused: 2, failed: 3, completed: 4, canceled: 5 }[status] ?? 9;
}
