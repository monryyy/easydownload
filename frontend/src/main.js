import './style.css';

import {
    AddDownloadWithOptions,
    CancelDownload,
    GetConfig,
    ListDownloads,
    OpenPath,
    PauseDownload,
    PickDownloadDir,
    RemoveDownload,
    ResumeDownload,
    RevealFile,
    SetConfig,
} from '../wailsjs/go/main/App';
import { ClipboardGetText, ClipboardSetText, EventsOn } from '../wailsjs/runtime/runtime';
import { icon } from './icons.js';
import {
    STATUS_META,
    esc,
    fileTypeInfo,
    formatBytes,
    formatETA,
    formatRelativeTime,
    formatSpeed,
    hostFromUrl,
    parseTime,
    percent,
    statusOrder,
} from './utils.js';

const state = {
    downloads: [],
    config: null,
    loaded: false,
    loadError: '',
    filter: 'all',
    sort: 'newest',
    search: '',
    speeds: new Map(),
    speedHistory: [],
    lastSpeedSample: 0,
    settingsTab: 'general',
    openMenuId: null,
    activeModal: null,
    lastFocus: null,
    confirmAction: null,
    ignoredIds: new Set(),
};

const app = document.querySelector('#app');

app.innerHTML = `
    <div class="app-shell">
        <header class="topbar">
            <div class="topbar-brand">
                <span class="app-logo" aria-hidden="true">${icon('download')}</span>
                <span class="app-title">EasyDownload</span>
            </div>
            <div class="topbar-search">
                <span class="search-icon" aria-hidden="true">${icon('search')}</span>
                <input id="search-input" type="search" placeholder="Search downloads..." autocomplete="off" aria-label="Search downloads"/>
                <kbd id="search-kbd" class="search-kbd">⌘K</kbd>
            </div>
            <button id="add-btn" class="btn btn-top-primary" type="button">${icon('plus')}Add Download</button>
        </header>

        <div class="app-body">
            <aside class="sidebar">
                <nav class="sidebar-nav" aria-label="Download filters">
                    <button type="button" class="nav-item active" data-filter="all" aria-current="page">
                        <span class="nav-icon">${icon('layers')}</span>
                        <span class="nav-label">All Downloads</span>
                        <span class="nav-count" data-count="all">0</span>
                    </button>
                    <button type="button" class="nav-item" data-filter="active">
                        <span class="nav-icon tone-accent">${icon('arrow-down-circle')}</span>
                        <span class="nav-label">Downloading</span>
                        <span class="nav-count" data-count="active">0</span>
                    </button>
                    <button type="button" class="nav-item" data-filter="queued">
                        <span class="nav-icon tone-warning">${icon('clock')}</span>
                        <span class="nav-label">Queued</span>
                        <span class="nav-count" data-count="queued">0</span>
                    </button>
                    <button type="button" class="nav-item" data-filter="completed">
                        <span class="nav-icon tone-success">${icon('check-circle')}</span>
                        <span class="nav-label">Completed</span>
                        <span class="nav-count" data-count="completed">0</span>
                    </button>
                    <button type="button" class="nav-item" data-filter="failed">
                        <span class="nav-icon tone-error">${icon('alert-circle')}</span>
                        <span class="nav-label">Failed</span>
                        <span class="nav-count" data-count="failed">0</span>
                    </button>
                </nav>

                <div class="sidebar-divider"></div>

                <nav class="sidebar-nav" aria-label="Application">
                    <button type="button" class="nav-item" id="sidebar-settings">
                        <span class="nav-icon">${icon('settings')}</span>
                        <span class="nav-label">Settings</span>
                    </button>
                    <button type="button" class="nav-item" id="sidebar-about">
                        <span class="nav-icon">${icon('info')}</span>
                        <span class="nav-label">About</span>
                    </button>
                </nav>

                <div class="sidebar-speed" aria-label="Combined download speed">
                    <div class="speed-head">
                        <span class="speed-icon" aria-hidden="true">${icon('chart')}</span>
                        <span>Total Speed</span>
                    </div>
                    <div class="speed-value" id="sidebar-speed-value">0 B/s</div>
                    <svg class="speed-spark" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
                        <path class="spark-area" id="spark-area" d=""/>
                        <polyline class="spark-line" id="spark-line" points=""/>
                    </svg>
                </div>
            </aside>

            <main class="main" id="main-scroll">
                <div class="main-inner">
                    <section class="summary-grid" aria-label="Download overview">
                        <article class="summary-card">
                            <div class="summary-icon tone-accent">${icon('download')}</div>
                            <div class="summary-copy">
                                <span class="summary-label">Active Downloads</span>
                                <strong class="summary-value" id="summary-active">0</strong>
                                <span class="summary-sub">Currently downloading</span>
                            </div>
                        </article>
                        <article class="summary-card">
                            <div class="summary-icon tone-speed">${icon('gauge')}</div>
                            <div class="summary-copy">
                                <span class="summary-label">Total Download Speed</span>
                                <strong class="summary-value" id="summary-speed">0 B/s</strong>
                                <span class="summary-sub">Combined live speed</span>
                            </div>
                        </article>
                        <article class="summary-card">
                            <div class="summary-icon tone-success">${icon('check-circle')}</div>
                            <div class="summary-copy">
                                <span class="summary-label">Completed Downloads</span>
                                <strong class="summary-value" id="summary-completed">0</strong>
                                <span class="summary-sub">Finished downloads</span>
                            </div>
                        </article>
                        <article class="summary-card">
                            <div class="summary-icon tone-neutral">${icon('hard-drive')}</div>
                            <div class="summary-copy">
                                <span class="summary-label">Total Data Transferred</span>
                                <strong class="summary-value" id="summary-transferred">0 B</strong>
                                <span class="summary-sub">Total downloaded</span>
                            </div>
                        </article>
                    </section>

                    <section class="downloads-panel" aria-label="Downloads">
                        <div class="panel-toolbar">
                            <nav class="filter-tabs" aria-label="Filter downloads">
                                <button type="button" class="filter-tab active" data-filter="all" aria-pressed="true">All</button>
                                <button type="button" class="filter-tab" data-filter="active" aria-pressed="false">Downloading</button>
                                <button type="button" class="filter-tab" data-filter="queued" aria-pressed="false">Queued</button>
                                <button type="button" class="filter-tab" data-filter="completed" aria-pressed="false">Completed</button>
                                <button type="button" class="filter-tab" data-filter="failed" aria-pressed="false">Failed</button>
                            </nav>
                            <div class="sort-control">
                                <label for="sort-select">Sort by:</label>
                                <select id="sort-select" aria-label="Sort downloads">
                                    <option value="newest">Newest first</option>
                                    <option value="oldest">Oldest first</option>
                                    <option value="name">Name</option>
                                    <option value="size">File size</option>
                                    <option value="status">Status</option>
                                </select>
                            </div>
                        </div>

                        <div id="list" class="download-list"></div>
                        <div id="empty" class="empty hidden"></div>
                    </section>
                </div>
            </main>
        </div>

        <div id="toasts" class="toasts" aria-live="polite"></div>

        <div id="add-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="add-title">
            <div class="modal-backdrop" data-close="add"></div>
            <div class="modal-card modal-md">
                <div class="modal-head">
                    <div class="modal-title-group">
                        <span class="modal-icon" aria-hidden="true">${icon('download')}</span>
                        <div>
                            <h2 id="add-title">Add new download</h2>
                            <p>Enter a URL to start a new download.</p>
                        </div>
                    </div>
                    <button type="button" class="icon-btn" data-close="add" title="Close" aria-label="Close">${icon('x')}</button>
                </div>

                <form id="add-form" novalidate>
                    <label>Download source</label>
                    <div class="source-options" role="group" aria-label="Download source">
                        <button type="button" class="source-option active" data-source="http" aria-pressed="true">${icon('globe')}HTTP / HTTPS</button>
                        <button type="button" class="source-option" data-source="magnet" aria-pressed="false" disabled title="Magnet links are not supported in this build">${icon('magnet')}Magnet</button>
                        <button type="button" class="source-option" data-source="torrent" aria-pressed="false" disabled title="Torrent downloads are not supported in this build">${icon('file')}Torrent</button>
                    </div>

                    <label for="url">Download URL</label>
                    <div class="input-with-icon">
                        <span class="input-icon" aria-hidden="true">${icon('link')}</span>
                        <input id="url" type="text" placeholder="Paste download link..." autocomplete="off" spellcheck="false" inputmode="url"/>
                        <button type="button" class="input-action" id="paste-url-btn" title="Paste from clipboard" aria-label="Paste from clipboard">${icon('clipboard')}</button>
                    </div>

                    <label for="add-dir">Save to</label>
                    <div class="folder-row">
                        <div class="input-with-icon grow">
                            <span class="input-icon" aria-hidden="true">${icon('folder')}</span>
                            <input id="add-dir" type="text" readonly/>
                        </div>
                        <button type="button" class="btn btn-secondary" id="add-pick-dir">Browse</button>
                    </div>

                    <div class="field-row">
                        <div>
                            <label for="add-name">Custom filename <span class="optional">(optional)</span></label>
                            <input id="add-name" type="text" placeholder="Keep server filename" autocomplete="off"/>
                        </div>
                    </div>

                    <label class="checkbox-row">
                        <input type="checkbox" id="start-immediately" checked/>
                        <span>
                            <strong>Start download immediately</strong>
                            <small>Uncheck to add it as paused</small>
                        </span>
                    </label>

                    <details class="advanced">
                        <summary>${icon('chevron-down')}Checksum verification</summary>
                        <div class="field-row">
                            <div>
                                <label for="algo">Checksum algorithm</label>
                                <select id="algo">
                                    <option value="">None</option>
                                    <option value="sha256">SHA-256</option>
                                    <option value="sha1">SHA-1</option>
                                    <option value="md5">MD5</option>
                                </select>
                            </div>
                            <div class="grow">
                                <label for="checksum">Expected hash</label>
                                <input id="checksum" type="text" placeholder="Optional" autocomplete="off" spellcheck="false"/>
                            </div>
                        </div>
                    </details>

                    <div id="add-error" class="form-error" role="alert"></div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" data-close="add">Cancel</button>
                        <button type="submit" class="btn btn-primary">Add Download</button>
                    </div>
                </form>
            </div>
        </div>

        <div id="settings-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="settings-title">
            <div class="modal-backdrop" data-close="settings"></div>
            <div class="modal-card modal-lg">
                <div class="modal-head">
                    <div class="modal-title-group">
                        <span class="modal-icon" aria-hidden="true">${icon('settings')}</span>
                        <div>
                            <h2 id="settings-title">Settings</h2>
                            <p>Manage how EasyDownload stores and transfers files.</p>
                        </div>
                    </div>
                    <button type="button" class="icon-btn" data-close="settings" title="Close" aria-label="Close">${icon('x')}</button>
                </div>

                <form id="settings-form" novalidate>
                    <div class="settings-layout">
                        <nav class="settings-nav" aria-label="Settings categories">
                            <button type="button" class="settings-tab active" data-settings-tab="general">${icon('sliders')}General</button>
                            <button type="button" class="settings-tab" data-settings-tab="downloads">${icon('download')}Downloads</button>
                            <button type="button" class="settings-tab" data-settings-tab="network">${icon('wifi')}Network</button>
                            <button type="button" class="settings-tab" data-settings-tab="storage">${icon('hard-drive')}Storage</button>
                            <button type="button" class="settings-tab" data-settings-tab="appearance">${icon('moon')}Appearance</button>
                        </nav>

                        <div class="settings-panels">
                            <section class="settings-panel" data-settings-panel="general">
                                <h3>General</h3>
                                <p class="panel-desc">Choose where completed downloads are saved by default.</p>
                                <label for="settings-download-dir">Download folder</label>
                                <div class="folder-row">
                                    <input id="settings-download-dir" type="text" readonly/>
                                    <button type="button" class="btn btn-secondary" id="settings-pick-dir">Browse</button>
                                </div>
                            </section>

                            <section class="settings-panel hidden" data-settings-panel="downloads">
                                <h3>Downloads</h3>
                                <p class="panel-desc">Control concurrency and how files are split into segments.</p>
                                <div class="field-row">
                                    <div>
                                        <label for="max-downloads">Concurrent downloads</label>
                                        <input id="max-downloads" type="number" min="1" max="10"/>
                                    </div>
                                    <div>
                                        <label for="max-conns">Connections per download</label>
                                        <input id="max-conns" type="number" min="1" max="32"/>
                                    </div>
                                </div>
                                <div class="field-row">
                                    <div>
                                        <label for="min-segment">Min segment size (MB)</label>
                                        <input id="min-segment" type="number" min="0.01" step="0.25"/>
                                    </div>
                                    <div>
                                        <label for="chunk-size">Chunk size (KB)</label>
                                        <input id="chunk-size" type="number" min="4" step="4"/>
                                    </div>
                                </div>
                            </section>

                            <section class="settings-panel hidden" data-settings-panel="network">
                                <h3>Network</h3>
                                <p class="panel-desc">Limit bandwidth and configure retry behaviour for failed transfers.</p>
                                <div class="field-row">
                                    <div>
                                        <label for="speed-limit">Speed limit (MB/s, 0 = unlimited)</label>
                                        <input id="speed-limit" type="number" min="0" step="0.5"/>
                                    </div>
                                    <div>
                                        <label for="retries">Retry attempts</label>
                                        <input id="retries" type="number" min="1" max="20"/>
                                    </div>
                                </div>
                                <div class="field-row">
                                    <div>
                                        <label for="retry-initial">Retry initial delay (ms)</label>
                                        <input id="retry-initial" type="number" min="100" step="100"/>
                                    </div>
                                    <div>
                                        <label for="retry-max">Retry max delay (ms)</label>
                                        <input id="retry-max" type="number" min="100" step="100"/>
                                    </div>
                                </div>
                            </section>

                            <section class="settings-panel hidden" data-settings-panel="storage">
                                <h3>Storage</h3>
                                <p class="panel-desc">Locations used by EasyDownload on this computer.</p>
                                <div class="info-row">
                                    <span>Download folder</span>
                                    <code id="settings-storage-download">—</code>
                                </div>
                                <div class="info-row">
                                    <span>State folder</span>
                                    <code id="settings-state-dir">—</code>
                                </div>
                                <p class="panel-note">Partial downloads are stored beside the destination file as <code>.part</code> files and removed when a download is canceled.</p>
                            </section>

                            <section class="settings-panel hidden" data-settings-panel="appearance">
                                <h3>Appearance</h3>
                                <p class="panel-desc">Visual theme used by the application.</p>
                                <div class="theme-option">
                                    <span class="theme-icon" aria-hidden="true">${icon('moon')}</span>
                                    <div>
                                        <strong>Dark</strong>
                                        <small>Current theme</small>
                                    </div>
                                    <span class="theme-check" aria-hidden="true">${icon('check')}</span>
                                </div>
                                <p class="panel-note">EasyDownload currently uses a single dark theme designed for desktop use.</p>
                            </section>
                        </div>
                    </div>

                    <div id="settings-error" class="form-error" role="alert"></div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" data-close="settings">Cancel</button>
                        <button type="submit" class="btn btn-primary">Save changes</button>
                    </div>
                </form>
            </div>
        </div>

        <div id="about-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="about-title">
            <div class="modal-backdrop" data-close="about"></div>
            <div class="modal-card modal-md">
                <div class="modal-head">
                    <div class="modal-title-group">
                        <span class="modal-icon" aria-hidden="true">${icon('info')}</span>
                        <div>
                            <h2 id="about-title">About EasyDownload</h2>
                            <p>Desktop HTTP/HTTPS download manager.</p>
                        </div>
                    </div>
                    <button type="button" class="icon-btn" data-close="about" title="Close" aria-label="Close">${icon('x')}</button>
                </div>

                <div class="about-hero">
                    <span class="about-logo" aria-hidden="true">${icon('download')}</span>
                    <div>
                        <h3>EasyDownload</h3>
                        <p>A small desktop download manager written in Go with a vanilla JavaScript UI, built with Wails v2.</p>
                    </div>
                </div>

                <div class="about-section">
                    <h4>Features</h4>
                    <ul class="feature-list">
                        <li>Parallel segmented HTTP and HTTPS downloads</li>
                        <li>Pause, resume and cancel with persistent state</li>
                        <li>Automatic retries with exponential backoff</li>
                        <li>Optional SHA-256, SHA-1 and MD5 verification</li>
                        <li>Global speed limiter and configurable queue concurrency</li>
                    </ul>
                </div>

                <div class="about-section">
                    <h4>Current locations</h4>
                    <div class="info-row">
                        <span>Download folder</span>
                        <code id="about-download-dir">—</code>
                    </div>
                    <div class="info-row">
                        <span>State folder</span>
                        <code id="about-state-dir">—</code>
                    </div>
                </div>

                <p class="about-note">Magnet links, torrents and browser integration are not included in this build.</p>

                <div class="modal-actions">
                    <button type="button" class="btn btn-primary" data-close="about">Close</button>
                </div>
            </div>
        </div>

        <div id="confirm-modal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
            <div class="modal-backdrop" data-close="confirm"></div>
            <div class="modal-card modal-sm">
                <div class="modal-head">
                    <h2 id="confirm-title">Confirm</h2>
                    <button type="button" class="icon-btn" data-close="confirm" title="Close" aria-label="Close">${icon('x')}</button>
                </div>
                <p id="confirm-message" class="confirm-message"></p>
                <label class="checkbox-row hidden" id="confirm-check-row">
                    <input type="checkbox" id="confirm-check"/>
                    <span><strong id="confirm-check-label"></strong></span>
                </label>
                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" data-close="confirm">Cancel</button>
                    <button type="button" class="btn btn-danger" id="confirm-ok">Confirm</button>
                </div>
            </div>
        </div>
    </div>
`;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const listEl = $('#list');
const emptyEl = $('#empty');
const searchInput = $('#search-input');
const addBtn = $('#add-btn');
const settingsBtn = $('#sidebar-settings');
const sortSelect = $('#sort-select');
const toastsEl = $('#toasts');

function setText(selector, value) {
    const el = typeof selector === 'string' ? $(selector) : selector;
    if (el) el.textContent = value;
}

function clampInt(value, min, max, fallback) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function trimNumber(value, digits) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '0';
    return String(parseFloat(n.toFixed(digits)));
}

function totalSpeed() {
    let total = 0;
    for (const speed of state.speeds.values()) total += speed;
    return total;
}

function totalTransferred() {
    return state.downloads.reduce((sum, d) => sum + Math.max(0, Number(d.downloaded) || 0), 0);
}

function queuePositions() {
    const queued = state.downloads
        .filter((d) => d.status === 'queued')
        .sort((a, b) => parseTime(a.createdAt) - parseTime(b.createdAt));
    const map = new Map();
    queued.forEach((d, index) => map.set(d.id, index + 1));
    return map;
}

function getVisibleDownloads() {
    const query = state.search.trim().toLowerCase();
    const items = state.downloads.filter((d) => {
        if (state.filter !== 'all' && d.status !== state.filter) return false;
        if (!query) return true;
        const statusLabel = STATUS_META[d.status]?.label || d.status;
        const haystack = `${d.name || ''} ${d.url || ''} ${statusLabel}`.toLowerCase();
        return haystack.includes(query);
    });

    const sorted = [...items];
    switch (state.sort) {
        case 'oldest':
            sorted.sort((a, b) => parseTime(a.createdAt) - parseTime(b.createdAt));
            break;
        case 'name':
            sorted.sort((a, b) => (a.name || a.url || '').localeCompare(b.name || b.url || ''));
            break;
        case 'size':
            sorted.sort((a, b) => (b.totalSize || 0) - (a.totalSize || 0));
            break;
        case 'status':
            sorted.sort((a, b) => statusOrder(a.status) - statusOrder(b.status) || parseTime(b.createdAt) - parseTime(a.createdAt));
            break;
        case 'newest':
        default:
            sorted.sort((a, b) => parseTime(b.createdAt) - parseTime(a.createdAt));
            break;
    }
    return sorted;
}

function emptyConfig() {
    if (state.search.trim()) {
        return {
            icon: 'search',
            title: 'No matching downloads',
            text: `Nothing matches “${state.search.trim()}”.`,
            action: 'clear-search',
            actionLabel: 'Clear search',
            actionIcon: 'x',
        };
    }
    switch (state.filter) {
        case 'active':
            return { icon: 'arrow-down-circle', title: 'No active downloads', text: 'Downloads that are currently transferring will appear here.' };
        case 'queued':
            return { icon: 'clock', title: 'Queue is empty', text: 'New downloads waiting for a free slot will appear here.' };
        case 'completed':
            return { icon: 'check-circle', title: 'No completed downloads yet', text: 'Finished downloads will be listed here.' };
        case 'failed':
            return { icon: 'alert-circle', title: 'No failed downloads', text: 'Anything that fails will show up here with details.' };
        default:
            return {
                icon: 'download',
                title: 'No downloads yet',
                text: 'Paste a link to start your first download.',
                action: 'add',
                actionLabel: 'Add Download',
                actionIcon: 'plus',
            };
    }
}

function showEmptyState() {
    const empty = emptyConfig();
    emptyEl.innerHTML = `
        <div class="empty-icon" aria-hidden="true">${icon(empty.icon)}</div>
        <h2>${esc(empty.title)}</h2>
        <p>${esc(empty.text)}</p>
        ${empty.action ? `<button type="button" class="btn btn-primary" data-empty-action="${empty.action}">${icon(empty.actionIcon)}${esc(empty.actionLabel)}</button>` : ''}
    `;
    emptyEl.classList.remove('hidden');
}

function renderList() {
    if (!state.loaded) {
        emptyEl.classList.add('hidden');
        listEl.innerHTML = `
            <div class="loading-state">
                <span class="spinner" aria-hidden="true"></span>
                <p>Loading downloads…</p>
            </div>
        `;
        return;
    }

    if (state.loadError) {
        emptyEl.classList.add('hidden');
        listEl.innerHTML = `
            <div class="error-state">
                <div class="empty-icon" aria-hidden="true">${icon('alert-circle')}</div>
                <h2>Could not load downloads</h2>
                <p>${esc(state.loadError)}</p>
                <button type="button" class="btn btn-primary" data-empty-action="retry-load">${icon('rotate-ccw')}Try again</button>
            </div>
        `;
        return;
    }

    const visible = getVisibleDownloads();
    if (visible.length === 0) {
        listEl.innerHTML = '';
        showEmptyState();
        return;
    }

    emptyEl.classList.add('hidden');
    const positions = queuePositions();
    listEl.innerHTML = visible.map((d) => renderDownloadCard(d, positions)).join('');
}

function renderCardProgress(d, pct, positions) {
    const id = esc(d.id);
    const totalKnown = d.totalSize > 0;
    const sizeText = totalKnown
        ? `${formatBytes(d.downloaded)} / ${formatBytes(d.totalSize)}`
        : formatBytes(d.downloaded);

    if (d.status === 'completed') {
        return `
            <div class="progress-section">
                <div class="progress-head">
                    <span class="progress-pct tone-success-text">100%</span>
                    <div class="progress-track"><div class="progress-fill tone-success" style="width:100%"></div></div>
                </div>
                <div class="progress-meta success-meta">
                    <span class="meta-item">${icon('check')}<span>${formatBytes(d.totalSize || d.downloaded)} · Finished ${esc(formatRelativeTime(d.updatedAt) || 'recently')}</span></span>
                </div>
            </div>
        `;
    }

    if (d.status === 'active') {
        return `
            <div class="progress-section">
                <div class="progress-head">
                    <span class="progress-pct" data-pct-for="${id}">${pct.toFixed(0)}%</span>
                    <div class="progress-track"><div class="progress-fill tone-accent" data-progress-for="${id}" style="width:${pct}%"></div></div>
                </div>
                <div class="progress-meta">
                    <span class="meta-item">${icon('gauge')}<span data-speed-for="${id}">${formatSpeed(state.speeds.get(d.id) || 0)}</span></span>
                    <span class="meta-item">${icon('clock')}<span data-eta-for="${id}">ETA —</span></span>
                    <span class="meta-item">${icon('database')}<span data-size-for="${id}">${sizeText}</span></span>
                </div>
            </div>
        `;
    }

    if (d.status === 'queued') {
        const pos = positions.get(d.id);
        const hasProgress = d.downloaded > 0 && totalKnown;
        return `
            <div class="progress-section">
                ${hasProgress ? `
                    <div class="progress-head">
                        <span class="progress-pct">${pct.toFixed(0)}%</span>
                        <div class="progress-track"><div class="progress-fill tone-warning" style="width:${pct}%"></div></div>
                    </div>
                ` : ''}
                <div class="progress-meta">
                    <span class="meta-item">${icon('clock')}<span>${pos ? `Queue position #${pos}` : 'Waiting in queue'}</span></span>
                    ${totalKnown ? `<span class="meta-item">${icon('database')}<span>${sizeText}</span></span>` : ''}
                </div>
            </div>
        `;
    }

    if (d.status === 'failed') {
        return `
            <div class="progress-section">
                ${totalKnown ? `
                    <div class="progress-head">
                        <span class="progress-pct">${pct.toFixed(0)}%</span>
                        <div class="progress-track"><div class="progress-fill tone-error" style="width:${pct}%"></div></div>
                    </div>
                ` : ''}
                <div class="progress-meta">
                    <span class="meta-item">${icon('database')}<span>${totalKnown ? sizeText : 'Download failed'}</span></span>
                </div>
            </div>
        `;
    }

    if (d.status === 'paused') {
        return `
            <div class="progress-section">
                <div class="progress-head">
                    <span class="progress-pct">${pct.toFixed(0)}%</span>
                    <div class="progress-track"><div class="progress-fill tone-warning" style="width:${pct}%"></div></div>
                </div>
                <div class="progress-meta">
                    <span class="meta-item">${icon('pause')}<span>Paused</span></span>
                    <span class="meta-item">${icon('database')}<span>${sizeText}</span></span>
                </div>
            </div>
        `;
    }

    return `
        <div class="progress-meta standalone">
            <span class="meta-item">${icon('x-circle')}<span>Canceled · partial data discarded</span></span>
        </div>
    `;
}

function renderCardActions(d) {
    const btn = (action, iconName, title, cls = '') => `
        <button type="button" class="icon-btn${cls ? ` ${cls}` : ''}" data-action="${action}" title="${title}" aria-label="${title}">${icon(iconName)}</button>
    `;

    switch (d.status) {
        case 'active':
        case 'queued':
            return btn('pause', 'pause', 'Pause') + btn('cancel', 'x', 'Cancel download', 'danger');
        case 'paused':
        case 'canceled':
            return btn('resume', 'play', 'Resume');
        case 'failed':
            return btn('resume', 'rotate-ccw', 'Retry');
        case 'completed':
            return btn('open', 'external-link', 'Open file') + btn('reveal', 'folder', 'Show in folder');
        default:
            return '';
    }
}

function renderCardMenu(d) {
    const items = [
        `<button type="button" class="menu-item" role="menuitem" data-action="copy-url">${icon('link')}Copy URL</button>`,
    ];
    if (d.finalPath && d.status !== 'completed') {
        items.push(`<button type="button" class="menu-item" role="menuitem" data-action="reveal">${icon('folder')}Show in folder</button>`);
    }
    items.push(`<button type="button" class="menu-item danger" role="menuitem" data-action="remove">${icon('trash')}Remove from history</button>`);
    return `<div class="card-menu" role="menu">${items.join('')}</div>`;
}

function renderDownloadCard(d, positions) {
    const id = esc(d.id);
    const status = STATUS_META[d.status] || { label: d.status, icon: 'file', tone: 'neutral' };
    const pct = percent(d);
    const type = fileTypeInfo(d.name || d.url);
    const host = hostFromUrl(d.url);
    const displayName = d.name || d.url || 'Download';
    const sourceLabel = host || 'Direct HTTP download';
    const isMenuOpen = state.openMenuId === d.id;

    return `
        <article class="download-card status-${esc(d.status)}" data-id="${id}">
            <div class="card-main">
                <div class="file-type-icon type-${type.category}" data-file-icon-for="${id}" aria-hidden="true">${icon(type.icon)}</div>
                <div class="card-body">
                    <div class="card-title-row">
                        <div class="card-heading">
                            <h3 class="file-name" data-name-for="${id}" title="${esc(displayName)}">${esc(displayName)}</h3>
                            <div class="file-meta">
                                <span data-type-label-for="${id}">${esc(type.label)}</span>
                                <span class="dot" aria-hidden="true">·</span>
                                <span data-host-for="${id}">${esc(sourceLabel)}</span>
                                <span class="inline-size${d.totalSize > 0 ? '' : ' hidden'}" data-inline-size-wrap-for="${id}"><span class="dot" aria-hidden="true">·</span><span data-inline-size-for="${id}">${formatBytes(d.totalSize)}</span></span>
                            </div>
                        </div>
                        <span class="status-pill status-${status.tone}" data-status-pill-for="${id}">${icon(status.icon)}${esc(status.label)}</span>
                    </div>
                    ${renderCardProgress(d, pct, positions)}
                    ${d.error ? `<div class="card-error">${icon('alert-circle')}<span>${esc(d.error)}</span></div>` : ''}
                </div>
                <div class="card-actions">
                    ${renderCardActions(d)}
                    <div class="menu-wrap">
                        <button type="button" class="icon-btn" data-action="menu" title="More actions" aria-label="More actions" aria-haspopup="menu" aria-expanded="${isMenuOpen}">${icon('more-horizontal')}</button>
                        ${isMenuOpen ? renderCardMenu(d) : ''}
                    </div>
                </div>
            </div>
        </article>
    `;
}

function renderSparkline() {
    const line = $('#spark-line');
    const area = $('#spark-area');
    if (!line || !area) return;

    let values = state.speedHistory.length ? [...state.speedHistory] : [0, 0];
    if (values.length === 1) values = [values[0], values[0]];
    const max = Math.max(...values, 1);
    const width = 200;
    const height = 48;
    const top = 6;
    const bottom = 40;
    const stepX = width / (values.length - 1);
    const points = values.map((value, index) => {
        const x = index * stepX;
        const y = bottom - (Math.max(0, value) / max) * (bottom - top);
        return [x, y];
    });
    const pointString = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    line.setAttribute('points', pointString);
    area.setAttribute('d', `M0 ${height} L${pointString.replaceAll(' ', ' L')} L${width} ${height} Z`);
}

function updateSpeedUI() {
    const speed = formatSpeed(totalSpeed());
    setText('#summary-speed', speed);
    setText('#sidebar-speed-value', speed);
    renderSparkline();
}

function updateTransferredUI() {
    setText('#summary-transferred', formatBytes(totalTransferred()));
}

function updateCounts() {
    const counts = {
        all: state.downloads.length,
        active: state.downloads.filter((d) => d.status === 'active').length,
        queued: state.downloads.filter((d) => d.status === 'queued').length,
        completed: state.downloads.filter((d) => d.status === 'completed').length,
        failed: state.downloads.filter((d) => d.status === 'failed').length,
    };
    $$('[data-count]').forEach((el) => {
        el.textContent = String(counts[el.dataset.count] ?? 0);
    });
}

function updateOverview() {
    setText('#summary-active', String(state.downloads.filter((d) => d.status === 'active').length));
    setText('#summary-completed', String(state.downloads.filter((d) => d.status === 'completed').length));
    updateCounts();
    updateTransferredUI();
    updateSpeedUI();
}

function recordSpeedSample() {
    const now = Date.now();
    if (now - state.lastSpeedSample < 450) return;
    state.lastSpeedSample = now;
    state.speedHistory.push(totalSpeed());
    if (state.speedHistory.length > 28) state.speedHistory.shift();
    renderSparkline();
}

function upsertDownload(d) {
    if (!d || !d.id || state.ignoredIds.has(d.id)) return;
    const idx = state.downloads.findIndex((item) => item.id === d.id);
    if (idx >= 0) state.downloads[idx] = { ...state.downloads[idx], ...d };
    else state.downloads.unshift(d);

    if (d.status !== 'active') state.speeds.delete(d.id);

    if (!state.downloads.some((item) => item.status === 'active')) {
        const last = state.speedHistory[state.speedHistory.length - 1];
        if (last !== 0) {
            state.speedHistory.push(0);
            if (state.speedHistory.length > 28) state.speedHistory.shift();
        }
    }

    renderList();
    updateOverview();
}

function removeLocalDownload(id) {
    state.downloads = state.downloads.filter((d) => d.id !== id);
    state.speeds.delete(id);
    if (state.openMenuId === id) state.openMenuId = null;
    renderList();
    updateOverview();
}

function updateProgress(ev) {
    if (!ev || !ev.id) return;
    const d = state.downloads.find((item) => item.id === ev.id);
    if (!d) return;

    const previousName = d.name;
    d.downloaded = ev.downloaded;
    d.totalSize = ev.total;
    if (ev.name) d.name = ev.name;
    state.speeds.set(ev.id, ev.speed || 0);

    const card = listEl.querySelector(`[data-id="${CSS.escape(ev.id)}"]`);
    if (card) {
        if (previousName !== d.name) {
            const nameEl = card.querySelector(`[data-name-for="${CSS.escape(ev.id)}"]`);
            if (nameEl) {
                nameEl.textContent = d.name || d.url;
                nameEl.title = d.name || d.url;
            }
            const type = fileTypeInfo(d.name || d.url);
            const iconEl = card.querySelector(`[data-file-icon-for="${CSS.escape(ev.id)}"]`);
            if (iconEl) {
                iconEl.className = `file-type-icon type-${type.category}`;
                iconEl.innerHTML = icon(type.icon);
            }
            const typeLabel = card.querySelector(`[data-type-label-for="${CSS.escape(ev.id)}"]`);
            if (typeLabel) typeLabel.textContent = type.label;
        }

        const pct = ev.total > 0 ? Math.min(100, (ev.downloaded / ev.total) * 100) : 0;
        const bar = card.querySelector(`[data-progress-for="${CSS.escape(ev.id)}"]`);
        if (bar) bar.style.width = `${pct}%`;
        const pctEl = card.querySelector(`[data-pct-for="${CSS.escape(ev.id)}"]`);
        if (pctEl) pctEl.textContent = `${pct.toFixed(0)}%`;
        const sizeEl = card.querySelector(`[data-size-for="${CSS.escape(ev.id)}"]`);
        if (sizeEl) sizeEl.textContent = `${formatBytes(ev.downloaded)} / ${formatBytes(ev.total)}`;
        const speedEl = card.querySelector(`[data-speed-for="${CSS.escape(ev.id)}"]`);
        if (speedEl) speedEl.textContent = formatSpeed(ev.speed);
        const etaEl = card.querySelector(`[data-eta-for="${CSS.escape(ev.id)}"]`);
        if (etaEl) etaEl.textContent = ev.eta >= 0 ? `ETA ${formatETA(ev.eta)}` : 'ETA —';
        const inlineWrap = card.querySelector(`[data-inline-size-wrap-for="${CSS.escape(ev.id)}"]`);
        if (inlineWrap && ev.total > 0) inlineWrap.classList.remove('hidden');
        const inlineSize = card.querySelector(`[data-inline-size-for="${CSS.escape(ev.id)}"]`);
        if (inlineSize && ev.total > 0) inlineSize.textContent = formatBytes(ev.total);
    }

    updateTransferredUI();
    updateSpeedUI();
    recordSpeedSample();
}

function setFilter(filter) {
    state.filter = filter;
    $$('[data-filter]').forEach((el) => {
        const isActive = el.dataset.filter === filter;
        el.classList.toggle('active', isActive);
        if (el.classList.contains('filter-tab')) {
            el.setAttribute('aria-pressed', String(isActive));
        } else if (el.classList.contains('nav-item')) {
            if (isActive) el.setAttribute('aria-current', 'page');
            else el.removeAttribute('aria-current');
        }
    });
    if (state.openMenuId) state.openMenuId = null;
    renderList();
}

function toast(message, kind = 'info') {
    const iconName = kind === 'success' ? 'check-circle' : kind === 'error' ? 'alert-circle' : 'info';
    const el = document.createElement('div');
    el.className = `toast toast-${kind}`;
    el.innerHTML = `${icon(iconName)}<span>${esc(message)}</span>`;
    while (toastsEl.children.length >= 4) {
        toastsEl.firstElementChild.remove();
    }
    toastsEl.appendChild(el);
    setTimeout(() => el.remove(), 4500);
}

async function runAction(action, ...args) {
    try {
        await action(...args);
        return true;
    } catch (err) {
        toast(`Error: ${err}`, 'error');
        return false;
    }
}

const MODAL_NAMES = ['add', 'settings', 'about', 'confirm'];

function openModal(name) {
    if (!state.activeModal) state.lastFocus = document.activeElement;
    if (state.openMenuId) {
        state.openMenuId = null;
        renderList();
    }
    MODAL_NAMES.forEach((modalName) => {
        const el = $(`#${modalName}-modal`);
        if (el) el.classList.toggle('hidden', modalName !== name);
    });
    state.activeModal = name;
    setTimeout(() => {
        if (state.activeModal !== name) return;
        const modal = $(`#${name}-modal`);
        if (!modal || modal.contains(document.activeElement)) return;
        const target = modal.querySelector(
            'input:not([readonly]):not([disabled]), select:not([disabled]), button:not([disabled])'
        );
        if (target) target.focus();
    }, 20);
}

function closeModal(name) {
    const el = $(`#${name}-modal`);
    if (el) el.classList.add('hidden');
    if (name === 'confirm') state.confirmAction = null;
    if (state.activeModal === name) {
        state.activeModal = null;
        if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
            state.lastFocus.focus();
        }
        state.lastFocus = null;
    }
}

function trapFocus(ev) {
    if (!state.activeModal) return;
    const modal = $(`#${state.activeModal}-modal`);
    if (!modal) return;
    const focusable = Array.from(modal.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
    )).filter((el) => el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
    }
}

function validateAddUrl({ showEmpty = false } = {}) {
    const url = $('#url').value.trim();
    if (!url) return showEmpty ? 'Enter a URL to download.' : '';

    let parsed;
    try {
        parsed = new URL(url);
    } catch {
        return 'Enter a valid HTTP or HTTPS URL.';
    }
    if (parsed.protocol === 'magnet:') return 'Magnet links are not supported in this build.';
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return 'Only HTTP and HTTPS downloads are supported.';
    }
    if (!parsed.hostname) return 'Enter a valid HTTP or HTTPS URL.';
    if (state.downloads.some((d) => d.url === url)) {
        return 'This URL is already in your downloads list.';
    }
    return '';
}

function setAddError(message) {
    $('#add-error').textContent = message || '';
}

async function readClipboardText() {
    try {
        return (await ClipboardGetText()) || '';
    } catch {
        if (navigator.clipboard?.readText) return await navigator.clipboard.readText();
        throw new Error('Clipboard is unavailable');
    }
}

async function maybePrefillFromClipboard() {
    if ($('#url').value.trim()) return;
    try {
        const text = (await readClipboardText()).trim();
        if (/^https?:\/\/\S+$/i.test(text)) {
            $('#url').value = text;
            setAddError(validateAddUrl());
        }
    } catch {
        // Clipboard access is best-effort; the user can still paste manually.
    }
}

function openAddModal() {
    if (!state.config) {
        toast('Settings are still loading.', 'error');
        return;
    }
    $('#add-form').reset();
    $('#url').value = '';
    $('#add-dir').value = state.config.downloadDir || '';
    $('#add-name').value = '';
    $('#algo').value = '';
    $('#checksum').value = '';
    $('#start-immediately').checked = true;
    const advanced = $('.advanced');
    if (advanced) advanced.open = false;
    setAddError('');
    $$('.source-option').forEach((el) => {
        const active = el.dataset.source === 'http';
        el.classList.toggle('active', active);
        el.setAttribute('aria-pressed', String(active));
    });
    openModal('add');
    setTimeout(() => {
        $('#url').focus();
        maybePrefillFromClipboard();
    }, 30);
}

async function pasteUrlFromClipboard() {
    try {
        const text = (await readClipboardText()).trim();
        if (!text) {
            setAddError('Clipboard is empty.');
            return;
        }
        $('#url').value = text;
        setAddError(validateAddUrl());
        $('#url').focus();
    } catch {
        setAddError('Could not read clipboard. Paste manually with Ctrl/Cmd+V.');
    }
}

function populateSettingsForm(cfg) {
    $('#settings-download-dir').value = cfg.downloadDir || '';
    $('#settings-storage-download').textContent = cfg.downloadDir || '—';
    $('#settings-state-dir').textContent = cfg.stateDir || '—';
    $('#max-downloads').value = cfg.maxConcurrentDownloads;
    $('#max-conns').value = cfg.maxConnectionsPerDownload;
    $('#min-segment').value = trimNumber((cfg.minSegmentSize || 0) / (1024 * 1024), 2);
    $('#chunk-size').value = Math.round((cfg.chunkSize || 0) / 1024);
    $('#speed-limit').value = cfg.globalSpeedLimit ? trimNumber(cfg.globalSpeedLimit / (1024 * 1024), 1) : 0;
    $('#retries').value = cfg.retryMaxAttempts;
    $('#retry-initial').value = cfg.retryInitialDelayMs;
    $('#retry-max').value = cfg.retryMaxDelayMS;
    $('#settings-error').textContent = '';
}

function setSettingsTab(tab) {
    state.settingsTab = tab;
    $$('.settings-tab').forEach((el) => {
        el.classList.toggle('active', el.dataset.settingsTab === tab);
    });
    $$('.settings-panel').forEach((panel) => {
        panel.classList.toggle('hidden', panel.dataset.settingsPanel !== tab);
    });
}

function openSettingsModal() {
    if (!state.config) {
        toast('Settings are still loading.', 'error');
        return;
    }
    populateSettingsForm(state.config);
    setSettingsTab(state.settingsTab || 'general');
    openModal('settings');
}

function openAboutModal() {
    if (state.config) {
        setText('#about-download-dir', state.config.downloadDir || '—');
        setText('#about-state-dir', state.config.stateDir || '—');
    }
    openModal('about');
}

function openConfirm({ title, message, confirmLabel = 'Confirm', danger = true, checkbox = null, onConfirm }) {
    setText('#confirm-title', title);
    setText('#confirm-message', message);
    const ok = $('#confirm-ok');
    ok.textContent = confirmLabel;
    ok.classList.toggle('btn-danger', danger);
    ok.classList.toggle('btn-primary', !danger);

    const row = $('#confirm-check-row');
    if (checkbox) {
        row.classList.remove('hidden');
        setText('#confirm-check-label', checkbox.label);
        $('#confirm-check').checked = !!checkbox.checked;
    } else {
        row.classList.add('hidden');
        $('#confirm-check').checked = false;
    }

    state.confirmAction = onConfirm;
    openModal('confirm');
    setTimeout(() => ok.focus(), 30);
}

async function handleRemove(d) {
    const confirmRemove = async (deleteFile) => {
        state.ignoredIds.add(d.id);
        const ok = await runAction(RemoveDownload, d.id, deleteFile);
        if (ok) {
            removeLocalDownload(d.id);
            toast(deleteFile ? 'Download and file removed' : 'Removed from history', 'success');
        } else {
            state.ignoredIds.delete(d.id);
            await loadAppData();
        }
    };

    if (d.status === 'completed') {
        openConfirm({
            title: 'Remove download?',
            message: `Remove “${d.name || d.url}” from your download history?`,
            confirmLabel: 'Remove',
            danger: true,
            checkbox: { label: 'Also delete the downloaded file from disk', checked: false },
            onConfirm: () => confirmRemove($('#confirm-check').checked),
        });
        return;
    }

    openConfirm({
        title: 'Remove download?',
        message: `Remove “${d.name || d.url}” from the list? Any partial data will be discarded.`,
        confirmLabel: 'Remove',
        danger: true,
        onConfirm: () => confirmRemove(false),
    });
}

function handleCancel(d) {
    openConfirm({
        title: 'Cancel download?',
        message: `Stop “${d.name || d.url}” and discard its partial data?`,
        confirmLabel: 'Cancel download',
        danger: true,
        onConfirm: async () => {
            await runAction(CancelDownload, d.id);
        },
    });
}

async function copyUrl(url) {
    try {
        if (typeof ClipboardSetText === 'function') {
            const ok = await ClipboardSetText(url);
            if (ok === false) throw new Error('Clipboard write failed');
        } else if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(url);
        } else {
            throw new Error('Clipboard is unavailable');
        }
        toast('URL copied to clipboard', 'success');
    } catch {
        toast('Could not copy URL to clipboard', 'error');
    }
}

async function loadAppData() {
    state.loaded = false;
    state.loadError = '';
    renderList();

    try {
        const [cfg, list] = await Promise.all([GetConfig(), ListDownloads()]);
        state.config = cfg;
        state.downloads = Array.isArray(list) ? list : [];

        const activeIds = new Set(state.downloads.filter((d) => d.status === 'active').map((d) => d.id));
        for (const id of [...state.speeds.keys()]) {
            if (!activeIds.has(id)) state.speeds.delete(id);
        }

        state.loaded = true;
        addBtn.disabled = false;
        settingsBtn.disabled = false;
        renderList();
        updateOverview();
    } catch (err) {
        state.loaded = true;
        state.loadError = String(err);
        addBtn.disabled = true;
        settingsBtn.disabled = true;
        renderList();
        toast(`Could not load EasyDownload: ${err}`, 'error');
    }
}

// --- Events from the Go engine ---
EventsOn('download:state', (ev) => {
    if (!ev || !ev.download) return;
    upsertDownload(ev.download);
});
EventsOn('download:progress', (ev) => updateProgress(ev));
EventsOn('download:complete', (ev) => {
    toast(`Finished: ${ev.name || 'Download'}`, 'success');
});
EventsOn('download:error', (ev) => {
    toast(`Failed: ${ev.name || 'Download'} — ${ev.error}`, 'error');
});

// --- Static UI wiring ---
addBtn.onclick = openAddModal;
settingsBtn.onclick = openSettingsModal;
$('#sidebar-about').onclick = openAboutModal;

searchInput.addEventListener('input', () => {
    state.search = searchInput.value;
    if (state.openMenuId) state.openMenuId = null;
    renderList();
});

sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    renderList();
});

document.addEventListener('click', (ev) => {
    const closeTarget = ev.target.closest('[data-close]');
    if (closeTarget) {
        closeModal(closeTarget.dataset.close);
        return;
    }

    const emptyAction = ev.target.closest('[data-empty-action]');
    if (emptyAction) {
        const action = emptyAction.dataset.emptyAction;
        if (action === 'add') openAddModal();
        else if (action === 'clear-search') {
            searchInput.value = '';
            state.search = '';
            renderList();
        } else if (action === 'retry-load') {
            loadAppData();
        }
        return;
    }

    const filterBtn = ev.target.closest('[data-filter]');
    if (filterBtn) {
        setFilter(filterBtn.dataset.filter);
        return;
    }

    const settingsTab = ev.target.closest('[data-settings-tab]');
    if (settingsTab) {
        setSettingsTab(settingsTab.dataset.settingsTab);
        return;
    }

    if (state.openMenuId && !ev.target.closest('.menu-wrap')) {
        state.openMenuId = null;
        renderList();
    }
});

$('#add-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const url = $('#url').value.trim();
    const error = validateAddUrl({ showEmpty: true });
    if (error) {
        setAddError(error);
        $('#url').focus();
        return;
    }

    const algo = $('#algo').value;
    const hash = $('#checksum').value.trim();
    if (hash && !algo) {
        setAddError('Choose a checksum algorithm for the expected hash.');
        $('#algo').focus();
        return;
    }
    if (hash && !/^[0-9a-f]+$/i.test(hash)) {
        setAddError('The expected hash should contain only hexadecimal characters.');
        $('#checksum').focus();
        return;
    }

    const destDir = $('#add-dir').value.trim();
    const name = $('#add-name').value.trim();
    const startPaused = !$('#start-immediately').checked;

    setAddError('');
    const submitBtn = $('#add-form button[type="submit"]');
    submitBtn.disabled = true;
    try {
        const download = await AddDownloadWithOptions(url, algo, hash, destDir, name, startPaused);
        closeModal('add');
        toast(startPaused ? `Added paused: ${download.name || url}` : 'Download added', 'success');
        upsertDownload(download);
    } catch (err) {
        setAddError(String(err));
    } finally {
        submitBtn.disabled = false;
    }
});

$('#url').addEventListener('input', () => {
    const url = $('#url').value.trim();
    const duplicate = url && state.downloads.some((d) => d.url === url);
    setAddError(duplicate ? 'This URL is already in your downloads list.' : '');
});

$('#url').addEventListener('blur', () => {
    const error = validateAddUrl();
    if (error) setAddError(error);
});

$('#paste-url-btn').onclick = pasteUrlFromClipboard;

$('#add-pick-dir').onclick = async () => {
    try {
        const dir = await PickDownloadDir();
        if (dir) $('#add-dir').value = dir;
    } catch (err) {
        toast(`Could not choose folder: ${err}`, 'error');
    }
};

listEl.addEventListener('click', async (ev) => {
    const button = ev.target.closest('[data-action]');
    if (!button) return;
    const card = button.closest('[data-id]');
    if (!card) return;

    const id = card.dataset.id;
    const d = state.downloads.find((item) => item.id === id);
    if (!d) return;

    const action = button.dataset.action;
    if (action === 'menu') {
        state.openMenuId = state.openMenuId === id ? null : id;
        renderList();
        return;
    }

    if (state.openMenuId) {
        state.openMenuId = null;
        renderList();
    }

    switch (action) {
        case 'pause':
            await runAction(PauseDownload, id);
            break;
        case 'resume':
            await runAction(ResumeDownload, id);
            break;
        case 'cancel':
            handleCancel(d);
            break;
        case 'open':
            await runAction(OpenPath, d.finalPath);
            break;
        case 'reveal':
            await runAction(RevealFile, d.finalPath);
            break;
        case 'remove':
            handleRemove(d);
            break;
        case 'copy-url':
            await copyUrl(d.url);
            break;
    }
});

$('#settings-pick-dir').onclick = async () => {
    try {
        const dir = await PickDownloadDir();
        if (dir) {
            $('#settings-download-dir').value = dir;
            $('#settings-storage-download').textContent = dir;
        }
    } catch (err) {
        toast(`Could not choose folder: ${err}`, 'error');
    }
};

$('#settings-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const errorEl = $('#settings-error');
    errorEl.textContent = '';

    const downloadDir = $('#settings-download-dir').value.trim();
    const maxConcurrent = parseInt($('#max-downloads').value, 10);
    const maxConnections = parseInt($('#max-conns').value, 10);
    const minSegmentMB = parseFloat($('#min-segment').value);
    const chunkKB = parseFloat($('#chunk-size').value);
    const speedMB = parseFloat($('#speed-limit').value) || 0;
    const retries = parseInt($('#retries').value, 10);
    const retryInitial = parseInt($('#retry-initial').value, 10);
    const retryMax = parseInt($('#retry-max').value, 10);

    if (!downloadDir) {
        errorEl.textContent = 'Download folder must not be empty.';
        return;
    }
    if (!Number.isFinite(maxConcurrent) || maxConcurrent < 1) {
        errorEl.textContent = 'Concurrent downloads must be at least 1.';
        return;
    }
    if (!Number.isFinite(maxConnections) || maxConnections < 1) {
        errorEl.textContent = 'Connections per download must be at least 1.';
        return;
    }
    if (!Number.isFinite(minSegmentMB) || minSegmentMB <= 0) {
        errorEl.textContent = 'Min segment size must be greater than 0.';
        return;
    }
    if (!Number.isFinite(chunkKB) || chunkKB < 4) {
        errorEl.textContent = 'Chunk size must be at least 4 KB.';
        return;
    }
    if (!Number.isFinite(retries) || retries < 1) {
        errorEl.textContent = 'Retry attempts must be at least 1.';
        return;
    }
    if (!Number.isFinite(retryInitial) || !Number.isFinite(retryMax) || retryInitial < 100 || retryMax < retryInitial) {
        errorEl.textContent = 'Retry delays must be at least 100 ms and max delay cannot be less than initial delay.';
        return;
    }

    const next = {
        ...state.config,
        downloadDir,
        maxConcurrentDownloads: clampInt(maxConcurrent, 1, 10, 1),
        maxConnectionsPerDownload: clampInt(maxConnections, 1, 32, 1),
        minSegmentSize: Math.max(1024, Math.round(minSegmentMB * 1024 * 1024)),
        chunkSize: Math.max(4096, Math.round(chunkKB * 1024)),
        globalSpeedLimit: Math.max(0, Math.round(speedMB * 1024 * 1024)),
        retryMaxAttempts: clampInt(retries, 1, 20, 1),
        retryInitialDelayMs: Math.max(100, Math.round(retryInitial)),
        retryMaxDelayMS: Math.max(100, Math.round(retryMax)),
    };

    const saveBtn = $('#settings-form button[type="submit"]');
    saveBtn.disabled = true;
    try {
        await SetConfig(next);
        state.config = next;
        closeModal('settings');
        toast('Settings saved', 'success');
    } catch (err) {
        errorEl.textContent = String(err);
    } finally {
        saveBtn.disabled = false;
    }
});

$('#confirm-ok').addEventListener('click', async () => {
    const ok = $('#confirm-ok');
    if (ok.disabled) return;
    const action = state.confirmAction;
    ok.disabled = true;
    try {
        if (action) await action();
    } catch (err) {
        toast(`Error: ${err}`, 'error');
    } finally {
        ok.disabled = false;
        closeModal('confirm');
    }
});

document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
        if (state.openMenuId) {
            state.openMenuId = null;
            renderList();
            return;
        }
        if (state.activeModal) {
            ev.preventDefault();
            closeModal(state.activeModal);
            return;
        }
    }

    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        searchInput.focus();
        searchInput.select();
    }

    if (ev.key === 'Tab' && state.activeModal) {
        trapFocus(ev);
    }
});

if (!/Mac/i.test(navigator.platform || '')) {
    $('#search-kbd').textContent = 'Ctrl K';
}

addBtn.disabled = true;
settingsBtn.disabled = true;
await loadAppData();
