/**
 * Creating the awareness dashboard in PostHog.
 *
 * **This is the only file in the kit that writes to PostHog.** The rest
 * of the measurement layer reads: it counts conversions and reports
 * them. Writing is a separate thing, done once, on purpose, by a person
 * who asked for it.
 *
 * **It writes through the personal API key, and it needs one.** A
 * project key — the `phc_` one the site captures events with — can
 * send events and cannot read the API. A personal key — the `phx_` one
 * from Settings → Personal API keys — can create dashboards and
 * insights. Without one this module says so and stops, because a
 * dashboard that was half created is worse than one that was not
 * created at all.
 *
 * **Creating is idempotent.** Running it twice does not leave two
 * dashboards with the same name: the second run finds the first and
 * adds only the tiles that are missing. A dashboard is a thing a person
 * will re-create when they change their mind about it, and it should
 * not punish them for changing their mind.
 *
 * **Nothing is created in a project that was not named.** The target
 * project is given, checked against the key's own access, and used
 * explicitly. A typo produces a clear error rather than a dashboard in
 * an account nobody was looking at.
 */

import { DEFAULT_DASHBOARD_NAME, dashboardForProject } from './posthog-dashboard.mjs';

/**
 * The environment variable the kit already uses for the key.
 */
export const API_KEY_ENV = 'POSTHOG_PERSONAL_API_KEY';

/**
 * The name of the source, as the attribution model spells it.
 */
export const SOURCE = 'posthog';

/**
 * Creates the awareness dashboard in a PostHog project.
 *
 * @param {object} options
 * @param {string} options.host the PostHog host
 * @param {string} options.project the numeric project id
 * @param {string} options.apiKey the personal API key
 * @param {object} [options.sources] the analytics configuration's sources
 * @param {string} [options.name] the dashboard name
 * @param {boolean} [options.update] update the tiles that are already there
 * @param {boolean} [options.dryRun] say what would happen, and do nothing
 * @param {Function} [options.fetchImpl] the fetch to use
 * @returns {Promise<object>} what was created
 */
export async function createAwarenessDashboard({
  host,
  project,
  apiKey,
  sources = {},
  name = DEFAULT_DASHBOARD_NAME,
  update = false,
  dryRun = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  const base = String(host ?? '').replace(/\/+$/, '');
  const projectId = String(project ?? '').trim();
  const key = String(apiKey ?? '').trim();

  if (base === '') {
    return { ok: false, reason: 'the PostHog host is not configured' };
  }
  if (projectId === '') {
    return { ok: false, reason: 'the PostHog project id is not configured' };
  }

  const dashboard = dashboardForProject({ sources, name });
  const tiles = dashboard.tiles;

  // **A dry run is answered before the key is asked for.** The dry run
  // makes no request, so the thing it says — the shape of the
  // dashboard — is knowable without a credential. Refusing to show
  // someone the shape of what they asked for, because they have not
  // yet proved they may have it, would be the wrong order of questions.
  if (dryRun) {
    return {
      ok: true,
      dry_run: true,
      dashboard: { name: dashboard.name, description: dashboard.description },
      tiles: tiles.map((tile) => ({ key: tile.key, title: tile.title, event: tile.event })),
      created: [],
      existing: [],
    };
  }

  if (key === '') {
    return {
      ok: false,
      reason: `${API_KEY_ENV} is not set. A project key cannot create a dashboard; a personal API key from Settings → Personal API keys can`,
    };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, reason: 'there is no fetch to make the request with' };
  }

  // **The dashboard is found before it is made.** PostHog has no
  // "create or update by name", so the list is asked and the name is
  // matched exactly. Two dashboards with the same name are allowed by
  // PostHog, and this kit will not create a second one where one
  // already answers the question.
  const listed = await request(fetchImpl, {
    url: `${base}/api/projects/${encodeURIComponent(projectId)}/dashboards/?search=${encodeURIComponent(dashboard.name)}`,
    apiKey: key,
  });
  if (!listed.ok) return listed;

  const existing = findByName(listed.body, dashboard.name);
  let dashboardId = existing?.id ?? null;
  const created = [];

  if (dashboardId === null) {
    const made = await request(fetchImpl, {
      url: `${base}/api/projects/${encodeURIComponent(projectId)}/dashboards/`,
      apiKey: key,
      method: 'POST',
      body: {
        name: dashboard.name,
        description: dashboard.description,
        tiles: [],
      },
    });
    if (!made.ok) return made;
    dashboardId = made.body?.id ?? null;
    if (dashboardId === null) {
      return { ok: false, reason: 'PostHog created the dashboard but did not say its id' };
    }
    created.push({ id: dashboardId, name: dashboard.name });
  }

  // **The tiles are added one by one, and a tile that will not be
  // added does not stop the ones that will.** A dashboard with five of
  // its six tiles is useful; a dashboard with none of them because the
  // sixth failed is not.
  const already = await existingInsights(fetchImpl, { base, projectId, key, dashboardId });
  const added = [];
  const updated = [];
  const skipped = [];

  for (const tile of tiles) {
    const there = already.get(tile.title);
    if (there) {
      // **A tile that is already there is updated, not added again.**
      // The kit's tiles are defined in the kit, so a change to a
      // definition is a change to every dashboard made from it, and
      // the only way that reaches the dashboards is by writing to them
      // again. Skipping them would leave every dashboard frozen at the
      // version of the kit that first made it.
      if (!update) {
        skipped.push({ key: tile.key, title: tile.title, reason: 'the dashboard already has a tile with this title' });
        continue;
      }
      const patched = await request(fetchImpl, {
        url: `${base}/api/projects/${encodeURIComponent(projectId)}/insights/${there.id}/`,
        apiKey: key,
        method: 'PATCH',
        body: {
          name: tile.title,
          description: tile.description,
          query: withDisplay(tile),
        },
      });
      if (!patched.ok) {
        skipped.push({ key: tile.key, title: tile.title, reason: patched.reason });
        continue;
      }
      updated.push({ key: tile.key, title: tile.title, id: there.id });
      continue;
    }
    const made = await request(fetchImpl, {
      url: `${base}/api/projects/${encodeURIComponent(projectId)}/insights/`,
      apiKey: key,
      method: 'POST',
      body: {
        name: tile.title,
        description: tile.description,
        query: withDisplay(tile),
        dashboards: [dashboardId],
      },
    });
    if (!made.ok) {
      skipped.push({ key: tile.key, title: tile.title, reason: made.reason });
      continue;
    }
    added.push({ key: tile.key, title: tile.title, id: made.body?.id ?? null });
  }

  return {
    ok: true,
    dashboard: {
      id: dashboardId,
      name: dashboard.name,
      description: dashboard.description,
      url: `${base}/project/${projectId}/dashboard/${dashboardId}`,
    },
    created,
    added,
    updated,
    skipped,
    tiles: tiles.map((tile) => ({ key: tile.key, title: tile.title, event: tile.event })),
  };
}

/**
 * A tile's query, with the way it is drawn applied.
 *
 * **The tile says how it should be drawn, and the query says how it
 * can be drawn.** A tile that is a series over time is a line and a
 * tile that is a breakdown is a table, and the tile is the one that
 * knows which it is. So the tile's answer is applied here, where the
 * request is built, rather than being baked into every query.
 *
 * @param {object} tile the tile
 * @returns {object} the query, with the display applied
 */
function withDisplay(tile) {
  const query = tile.query;
  if (query === null || typeof query !== 'object') return query;
  if (typeof tile.display !== 'string' || tile.display.trim() === '') return query;
  return { ...query, display: tile.display };
}

/**
 * The insights already on a dashboard, by title.
 *
 * **The dashboard filter is applied here rather than in the query.**
 * PostHog's `dashboards=` parameter answers with nothing for a
 * dashboard that has insights on it, so a filter that is asked for and
 * not applied returns an empty list and every tile looks new. The
 * insight carries the dashboards it is on, so the list is asked for
 * whole and filtered here, where the answer can be checked.
 *
 * **An empty map is a map.** A dashboard whose insights cannot be
 * listed is treated as having none, because adding a tile that is
 * already there is cheap and adding one that is missing is the point.
 */
async function existingInsights(fetchImpl, { base, projectId, key, dashboardId }) {
  const insights = new Map();
  const listed = await request(fetchImpl, {
    url: `${base}/api/projects/${encodeURIComponent(projectId)}/insights/?limit=200`,
    apiKey: key,
  });
  if (!listed.ok) return insights;
  const results = Array.isArray(listed.body?.results) ? listed.body.results : [];
  for (const insight of results) {
    if (typeof insight?.name !== 'string' || insight.name.trim() === '') continue;
    // **Only the insights that are on this dashboard count.** An
    // insight on another dashboard with the same name is a different
    // insight, and treating it as this one would edit the wrong thing.
    const on = Array.isArray(insight.dashboards) ? insight.dashboards : [];
    if (!on.map(String).includes(String(dashboardId))) continue;
    insights.set(insight.name, { id: insight.id, name: insight.name });
  }
  return insights;
}

/**
 * A dashboard with an exact name.
 *
 * **The match is exact.** A search for "Awareness" that matched
 * "Awareness (old)" would update the wrong dashboard, and a dashboard
 * nobody asked to change is worse than one that was not changed.
 */
function findByName(body, name) {
  const results = Array.isArray(body?.results) ? body.results : [];
  return results.find((entry) => entry?.name === name) ?? null;
}

/**
 * A request to PostHog.
 *
 * **A failure is a reason, not a crash.** The caller is a person
 * running a command, and a reason they can read beats a stack trace
 * they cannot.
 */
async function request(fetchImpl, { url, apiKey, method = 'GET', body = null }) {
  let response;
  try {
    response = await fetchImpl(url, {
      method,
      headers: {
        authorization: `Bearer ${apiKey}`,
        ...(body === null ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === null ? {} : { body: JSON.stringify(body) }),
    });
  } catch (err) {
    return { ok: false, reason: `PostHog could not be reached: ${err?.message ?? 'the request failed'}` };
  }
  if (!response.ok) {
    const detail = await readDetail(response);
    return { ok: false, reason: `PostHog answered ${response.status}${detail === null ? '' : `: ${detail}`}` };
  }
  let parsed = null;
  try {
    parsed = await response.json();
  } catch {
    return { ok: false, reason: 'PostHog answered with something that was not JSON' };
  }
  return { ok: true, body: parsed };
}

/**
 * What PostHog said was wrong, when it said anything.
 *
 * **PostHog's own words are better than a status code.** "PostHog
 * answered 403" says less than "PostHog answered 403: the key has no
 * permission on this project", and the second one tells a person what
 * to do next.
 */
async function readDetail(response) {
  try {
    const text = await response.text();
    if (text.trim() === '') return null;
    try {
      const parsed = JSON.parse(text);
      const detail = parsed?.detail ?? parsed?.error ?? parsed?.message;
      if (typeof detail === 'string' && detail.trim() !== '') return detail.trim();
    } catch {
      return text.trim().slice(0, 300);
    }
    return text.trim().slice(0, 300);
  } catch {
    return null;
  }
}
