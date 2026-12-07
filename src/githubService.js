/**
 * Dynamic GitHub Repository Service for @rehaanalam0078-alm
 * Uses public GitHub REST API with localStorage caching (15-min TTL)
 * and curated fallback data when offline or rate-limited.
 */

const CACHE_KEY = 'rehaan_github_repos_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

export const CURATED_REPOS_FALLBACK = [
  {
    name: 'FIT-AI',
    description: 'AI-powered fitness companion with Gemini AI, Health Connect, and ML Kit Pose Detection.',
    language: 'Kotlin',
    updated_at: '2026-10-12',
    stargazers_count: 0,
    forks_count: 0,
    html_url: 'https://github.com/rehaanalam0078-alm/FIT-AI',
    topics: ['android', 'ai', 'portfolio'],
  },
  {
    name: 'My_Wallpaper',
    description: 'Android wallpaper app with Firebase authentication and Cloudinary content management.',
    language: 'Kotlin',
    updated_at: '2026-08-14',
    stargazers_count: 0,
    forks_count: 0,
    html_url: 'https://github.com/rehaanalam0078-alm/My_Wallpaper',
    topics: ['android', 'kotlin', 'portfolio'],
  },
  {
    name: 'Doddle_Arena',
    description: 'Real-time multiplayer drawing-and-guessing party game with React, TypeScript, and Socket.IO.',
    language: 'TypeScript',
    updated_at: '2026-10-18',
    stargazers_count: 0,
    forks_count: 0,
    html_url: 'https://github.com/rehaanalam0078-alm/Doddle_Arena',
    topics: ['web-development', 'multiplayer', 'portfolio'],
  },
  {
    name: 'FalahPro-Rehaan',
    description: 'Islamic companion app built with Jetpack Compose, MVVM, and WorkManager.',
    language: 'Kotlin',
    updated_at: '2026-08-02',
    stargazers_count: 0,
    forks_count: 0,
    html_url: 'https://github.com/rehaanalam0078-alm/FalahPro-Rehaan',
    topics: ['android', 'portfolio'],
  },
];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderGitHubRepos(feedEl, repos) {
  if (!feedEl) return;
  feedEl.innerHTML = '';
  repos.slice(0, 4).forEach((repo) => {
    const card = document.createElement('a');
    card.href = repo.html_url;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
    card.className =
      'bg-dark-surface-container-low border border-dark-outline-variant rounded-xs p-6 flex flex-col justify-between gap-4 hover:border-dark-primary transition-colors duration-preview-hover';
    const dateText = repo.updated_at ? String(repo.updated_at).slice(0, 10) : '';
    const lang = repo.language || 'Code';
    const desc = repo.description || 'Repository on GitHub.';

    card.innerHTML = `
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-3">
          <h3 class="font-title text-title-md text-dark-on-surface truncate">${escapeHtml(repo.name)}</h3>
          <span class="font-mono text-mono-sm text-dark-secondary shrink-0">${escapeHtml(lang)}</span>
        </div>
        <p class="font-body text-body-sm text-dark-on-surface-variant text-pretty">${escapeHtml(desc)}</p>
      </div>
      <div class="pt-3 border-t border-dark-outline-variant flex items-center justify-between gap-4 font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
        <span>Updated ${escapeHtml(dateText)}</span>
        <span>★ ${Number(repo.stargazers_count || 0)} · Forks ${Number(repo.forks_count || 0)}</span>
      </div>
    `;
    feedEl.appendChild(card);
  });
}

export async function initGitHubFeed(feedEl) {
  if (!feedEl) return;

  // Render curated fallback immediately so layout never shifts
  renderGitHubRepos(feedEl, CURATED_REPOS_FALLBACK);

  const username = feedEl.getAttribute('data-github-user') || 'rehaanalam0078-alm';
  const excludeList = (feedEl.getAttribute('data-exclude-patterns') || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (Date.now() - cached.ts < CACHE_TTL_MS && Array.isArray(cached.repos) && cached.repos.length > 0) {
        renderGitHubRepos(feedEl, cached.repos);
        return;
      }
    }
  } catch (_) {}

  try {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=16`,
      { headers: { Accept: 'application/vnd.github+json' } }
    );
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return;

    const filtered = data.filter((repo) => {
      const lower = String(repo.name || '').toLowerCase();
      return !excludeList.some((pat) => lower.includes(pat));
    });

    if (filtered.length > 0) {
      renderGitHubRepos(feedEl, filtered);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), repos: filtered }));
      } catch (_) {}
    }
  } catch (_) {
    // Keep curated fallback silently
  }
}
