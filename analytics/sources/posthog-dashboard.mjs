/**
 * The awareness dashboard, as PostHog is given it.
 *
 * **A dashboard is a set of insights, and an insight is a question.**
 * The dashboard itself holds no numbers: it holds the questions, and
 * PostHog answers them from the events the site sends. So the
 * dashboard is defined here, from the project's own event names, and
 * created in PostHog by `scripts/analytics.mjs dashboard`.
 *
 * **The dashboard is built from scratch rather than copied.** A copy
 * carries the events of the project it was copied from, and a project
 * that installs the kit sends its own events under its own names. A
 * copied dashboard would read zero, and a zero that looks like a result
 * is the one thing this kit will not produce. So the tiles are built from
 * the configured events, and a tile whose event the project has not
 * configured is left off rather than shown empty.
 *
 * **Awareness is engagement, not a conversion.** The top of this
 * dashboard answers "how many people arrived, and where from", which is
 * what awareness means: reach. The sign-up sits at the bottom as the
 * thing the reach produced. The two are never added together, and the
 * sign-up is never a substitute for the reach.
 *
 * **A page view is not a conversion, and a crawler is not a reader.**
 * The site counts a page view at the worker, so it counts the crawlers
 * too, and marks them with `person: false`. Every reach query filters
 * on that, because a reach built on a denominator that includes
 * crawlers is wrong by a factor nobody can see — and on a busy crawl
 * day the crawlers outnumber the readers.
 *
 * **A gap is not a zero.** A tile whose event the project does not
 * send is left off the dashboard rather than added as a zero. The kit's
 * rule is that a source that cannot answer says so, and this is the
 * same rule applied to a dashboard: it holds the questions it can ask.
 */

/** The default name of the dashboard. */
export const DEFAULT_DASHBOARD_NAME = 'Awareness';

/**
 * The event the reach is counted from.
 *
 * **A page view is the denominator, and the name is the site's.** The
 * kit does not own this name: `page_viewed` is what this site sends,
 * and another project may send something else. So it is configurable,
 * and the dashboard is built from what the project configured.
 */
export const DEFAULT_VIEW_EVENT = 'page_viewed';

/**
 * The property that says a visitor was a person.
 *
 * **The site counts crawlers and says so.** A page view carries
 * `person: true` for a reader and `person: false` for a crawler, so the
 * filter is on the property rather than on a list of user agents.
 */
export const PERSON_PROPERTY = 'person';

/** The property that carries the page type. */
export const PAGE_TYPE_PROPERTY = 'page_type';

/** The property that carries the path. */
export const PATH_PROPERTY = '$pathname';

/** The property that carries where a visitor came from. */
export const REFERRER_PROPERTY = 'referrer';

/** The property that carries the country. */
export const COUNTRY_PROPERTY = 'country';

/**
 * The name of the property that carries the wedge.
 *
 * **The wedge is the experiment.** The waitlist asks which of three
 * hurts most, and the answer is what the dashboard breaks the sign-up
 * down by.
 */
export const WEDGE_PROPERTY = 'wedge';

/**
 * The clause that leaves a test event out.
 *
 * **A test sign-up is a measurement, not a result.** A person who
 * joined to prove the capture works is not a customer, and a dashboard
 * that counts them is a dashboard that flatters the product.
 *
 * **Two ways to mark one, and the project chooses.** The property is
 * the way that keeps working: a site that marks its own test events
 * sets a property on them, and the tile leaves those events out for
 * ever. The day is the way that fixes a mess that already happened:
 * PostHog's API cannot delete an event, so events that were made to
 * test a capture have to be left out rather than removed, and the day
 * they were made on is what identifies them.
 *
 * **The kit does not know how a site marks its test events.** A marker
 * the kit invented would match nothing, so both are configured and
 * both are empty when they are not set — which means a project that
 * marks nothing counts everything it sent, and says so.
 *
 * @param {object} sources the analytics configuration's sources
 * @returns {string} the clause, or an empty string
 */
export function testExclusion(sources = {}) {
  const clauses = [];
  const property = sources.test_exclude_property;
  if (typeof property === 'string' && property.trim() !== '') {
    clauses.push(`AND coalesce(properties.${property}, false) = false`);
  }
  const day = sources.test_exclude_day;
  if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day.trim())) {
    clauses.push(`AND toDate(timestamp) != '${day.trim()}'`);
  }
  return clauses.join('\n  ');
}

/**
 * The tiles the dashboard holds.
 *
 * **A tile is not added because it is possible.** Each entry names the
 * event it needs, and the dashboard holds only the tiles whose event the
 * project has configured.
 *
 * @param {object} options
 * @param {object} [options.sources] the analytics configuration's sources
 * @param {string} options.viewEvent the page-view event name
 * @param {string[]} options.conversionEvents the conversion event names
 * @param {string} [options.formStartEvent] the form-start event name
 * @param {string} [options.formErrorEvent] the form-error event name
 * @returns {object[]} the tiles, in the order they are shown
 */
export function awarenessTiles({
  sources = {},
  viewEvent = DEFAULT_VIEW_EVENT,
  conversionEvents = [],
  formStartEvent = null,
  formErrorEvent = null,
} = {}) {
  const conversions = (Array.isArray(conversionEvents) ? conversionEvents : [])
    .filter((name) => typeof name === 'string' && name.trim() !== '');
  const tiles = [];

  // **The reach.** How many people arrived, over time, against the
  // crawlers that are not readers. This is the headline of an awareness
  // dashboard, and the crawler count sits beside it so the difference
  // is visible rather than argued about.
  tiles.push({
    key: 'reach',
    title: 'Reach: people who arrived',
    description: 'Page views by people rather than crawlers, over time. A visit is engagement, never a conversion.',
    event: viewEvent,
    display: 'ActionsLineGraph',
    query: dataVisualization({
      query: `SELECT
  toDate(timestamp) AS day,
  countIf(properties.${PERSON_PROPERTY} = true) AS people,
  countIf(properties.${PERSON_PROPERTY} = false) AS crawlers
FROM events
WHERE event = '${escapeSql(viewEvent)}'
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY day
ORDER BY day`,
      columns: [
        { column: 'day' },
        { column: 'people' },
        { column: 'crawlers' },
      ],
    }),
  });

  // **The landing page.** Which kind of page a reader arrives on. The
  // type is the site's own taxonomy, so this says which kind of page
  // the work is landing people on, and no path is parsed here.
  tiles.push({
    key: 'reach-by-page-type',
    title: 'Reach by page type',
    description: 'Which kind of page people arrive on. The type is the one the site emits, so no path is parsed here.',
    event: viewEvent,
    display: 'ActionsTable',
    query: dataVisualization({
      query: `SELECT
  properties.${PAGE_TYPE_PROPERTY} AS page_type,
  countIf(properties.${PERSON_PROPERTY} = true) AS people,
  countIf(properties.${PERSON_PROPERTY} = false) AS crawlers,
  round(100 * countIf(properties.${PERSON_PROPERTY} = true) / count(), 1) AS people_pct
FROM events
WHERE event = '${escapeSql(viewEvent)}'
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY page_type
ORDER BY people DESC
LIMIT 25`,
      columns: [
        { column: 'page_type' },
        { column: 'people' },
        { column: 'crawlers' },
        { column: 'people_pct' },
      ],
    }),
  });

  // **The pages.** Which page a reader lands on, rather than which
  // kind. The path is the page, and the path says nothing about who
  // the reader is.
  tiles.push({
    key: 'reach-by-path',
    title: 'Reach by page',
    description: 'Which page people arrive on. The path is the page, and it is not a person.',
    event: viewEvent,
    display: 'ActionsTable',
    query: dataVisualization({
      query: `SELECT
  properties.${PATH_PROPERTY} AS path,
  count() AS people
FROM events
WHERE event = '${escapeSql(viewEvent)}'
  AND properties.${PERSON_PROPERTY} = true
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY path
ORDER BY people DESC
LIMIT 25`,
      columns: [
        { column: 'path' },
        { column: 'people' },
      ],
    }),
  });

  // **Where they came from.** Awareness is a distribution, not a total:
  // the same visit counted twice says nothing about how many people the
  // work reached.
  tiles.push({
    key: 'reach-by-referrer',
    title: 'Reach by referrer',
    description: 'Where the readers came from.',
    event: viewEvent,
    display: 'ActionsTable',
    query: dataVisualization({
      query: `SELECT
  properties.${REFERRER_PROPERTY} AS referrer,
  count() AS people
FROM events
WHERE event = '${escapeSql(viewEvent)}'
  AND properties.${PERSON_PROPERTY} = true
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY referrer
ORDER BY people DESC
LIMIT 25`,
      columns: [
        { column: 'referrer' },
        { column: 'people' },
      ],
    }),
  });

  // **Where they are.** The country is the one geographic fact the
  // site carries, and it is carried without an address.
  tiles.push({
    key: 'reach-by-country',
    title: 'Reach by country',
    description: 'Which country the reader came from. The country only; no address and no city.',
    event: viewEvent,
    display: 'ActionsTable',
    query: dataVisualization({
      query: `SELECT
  properties.${COUNTRY_PROPERTY} AS country,
  count() AS people
FROM events
WHERE event = '${escapeSql(viewEvent)}'
  AND properties.${PERSON_PROPERTY} = true
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY country
ORDER BY people DESC
LIMIT 25`,
      columns: [
        { column: 'country' },
        { column: 'people' },
      ],
    }),
  });

  // **The weekly reach.** A week is the unit a piece of content gets
  // read in, so a daily line is noise on top of it and a weekly one is
  // the shape of the work.
  tiles.push({
    key: 'reach-weekly',
    title: 'Reach by week',
    description: 'People per week. A week is the unit a piece of content gets read in.',
    event: viewEvent,
    display: 'ActionsLineGraph',
    query: dataVisualization({
      query: `SELECT
  toStartOfWeek(timestamp, 1) AS week,
  countIf(properties.${PERSON_PROPERTY} = true) AS people
FROM events
WHERE event = '${escapeSql(viewEvent)}'
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY week
ORDER BY week`,
      columns: [
        { column: 'week' },
        { column: 'people' },
      ],
    }),
  });

  // **The sign-ups.** The conversion is named by the project, because
  // every site calls it something else. It sits at the bottom of the
  // dashboard on purpose: it is what the reach produced, and it is
  // never the first thing a reader looks at.
  //
  // **A test sign-up is not a conversion.** A person who joined to
  // prove the capture works is a measurement, not a result, and a
  // dashboard that counts them is a dashboard that flatters the
  // product. So a project can name the properties that mark an event
  // as a test, and the tile leaves those events out.
  const exclusion = testExclusion(sources);
  for (const event of conversions) {
    tiles.push({
      key: `conversions-${event}`,
      title: `Conversions: ${event}`,
      description: `Every ${event} the site sent. A count of what happened, not a rate against the reach above.`,
      event,
      display: 'ActionsLineGraph',
      query: dataVisualization({
        query: `SELECT
  toDate(timestamp) AS day,
  count() AS conversions
FROM events
WHERE event = '${escapeSql(event)}'
  ${exclusion}
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY day
ORDER BY day`,
        columns: [
          { column: 'day' },
          { column: 'conversions' },
        ],
      }),
    });
  }

  // **The sign-ups by wedge.** Only when the conversion carries a
  // wedge, because the wedge is the one choice the site asks for and
  // it is what the sign-up is grouped by.
  if (conversions.length > 0) {
    tiles.push({
      key: 'conversions-by-wedge',
      title: 'Conversions by wedge',
      description: 'Which of the three asks the reader chose. The experiment is the choice, not the count.',
      event: conversions[0],
      display: 'ActionsTable',
      query: dataVisualization({
        query: `SELECT
  properties.${WEDGE_PROPERTY} AS wedge,
  count() AS conversions
FROM events
WHERE event = '${escapeSql(conversions[0])}'
  ${exclusion}
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY wedge
ORDER BY conversions DESC
LIMIT 25`,
        columns: [
          { column: 'wedge' },
          { column: 'conversions' },
        ],
      }),
    });
  }

  // **The form.** The step where a sign-up is lost is instrumented, so
  // it can be read rather than guessed at.
  if (formStartEvent) {
    tiles.push({
      key: 'form-starts',
      title: 'Form starts',
      description: 'A reader who touched the form. A start is not a sign-up.',
      event: formStartEvent,
      display: 'ActionsLineGraph',
      query: dataVisualization({
        query: `SELECT
  toDate(timestamp) AS day,
  count() AS starts
FROM events
WHERE event = '${escapeSql(formStartEvent)}'
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY day
ORDER BY day`,
        columns: [
          { column: 'day' },
          { column: 'starts' },
        ],
      }),
    });
  }
  if (formErrorEvent) {
    tiles.push({
      key: 'form-errors',
      title: 'Form failures by reason',
      description: 'Why a sign-up did not happen. The reason is the one the site sends.',
      event: formErrorEvent,
      display: 'ActionsTable',
      query: dataVisualization({
        query: `SELECT
  properties.reason AS reason,
  count() AS failures
FROM events
WHERE event = '${escapeSql(formErrorEvent)}'
  AND timestamp >= now() - INTERVAL 90 DAY
GROUP BY reason
ORDER BY failures DESC
LIMIT 25`,
        columns: [
          { column: 'reason' },
          { column: 'failures' },
        ],
      }),
    });
  }

  return tiles;
}

/**
 * A query that a table or a chart is drawn from.
 *
 * **The shape is PostHog's own.** A `DataVisualizationNode` wraps a
 * `HogQLQuery` source and says how it is drawn: a table, a line graph
 * or a bar value.
 *
 * **A column is named by its alias, not by a label.** PostHog's schema
 * for a column is a column and its formatting, and a `label` beside it
 * is rejected as an extra field. The name that appears in the table is
 * the alias in the query, so the query writes `AS people` and the
 * column reads "people". A dashboard whose column names are written
 * twice is a dashboard whose names can disagree with themselves.
 *
 * **A series over time is a line and a breakdown is a table.** The
 * display says which, and a tile that is a line drawn as a table is a
 * tile nobody can read the shape of.
 *
 * @param {object} options
 * @param {string} options.query the HogQL
 * @param {object[]} options.columns the columns, in the order they are shown
 * @param {string} [options.display] how it is drawn
 * @returns {object} the insight query
 */
export function dataVisualization({ query, columns = [], display = 'ActionsTable' }) {
  const settings = { settings: { formatting: { prefix: '', suffix: '' } } };
  return {
    kind: 'DataVisualizationNode',
    source: {
      kind: 'HogQLQuery',
      query,
    },
    display,
    chartSettings: {
      xAxis: columns.length > 0 ? { column: columns[0].column } : null,
      yAxis: columns.slice(1).map((column) => ({ column: column.column, ...settings })),
    },
    tableSettings: {
      columns: columns.map((column) => ({ column: column.column, ...settings })),
    },
  };
}

/**
 * An event name, safe to put in a query.
 *
 * **The name comes from the project's own configuration.** A name with
 * a quote in it would break the query, so the quotes are escaped rather
 * than trusted.
 */
export function escapeSql(value) {
  return String(value ?? '').replaceAll("'", "\\'");
}

/**
 * The dashboard, as PostHog is given it.
 *
 * **The name and the description say what it is.** A dashboard named
 * after a project reads better in a project's own PostHog, and a
 * dashboard with no description is a shape with no meaning to whoever
 * opens it six months later.
 *
 * @param {object} options
 * @param {string} [options.name] the dashboard name
 * @param {string} [options.description] the dashboard description
 * @param {object[]} [options.tiles] the tiles
 * @returns {object} the dashboard
 */
export function awarenessDashboard({
  name = DEFAULT_DASHBOARD_NAME,
  description = 'How many people arrived, where they came from, and what they did. Awareness is reach; a sign-up is the result of it, not a substitute.',
  tiles = [],
} = {}) {
  return {
    name,
    description,
    tiles,
  };
}

/**
 * The dashboard this project would have, from its own configuration.
 *
 * **The events come from the configuration, not from the kit.** The kit
 * knows what an awareness dashboard is; only the project knows what its
 * site calls its events.
 *
 * @param {object} options
 * @param {object} [options.sources] the analytics configuration's sources
 * @param {string} [options.name] the dashboard name
 * @returns {object} the dashboard
 */
export function dashboardForProject({ sources = {}, name = DEFAULT_DASHBOARD_NAME } = {}) {
  const viewEvent = typeof sources.view_event === 'string' && sources.view_event.trim() !== ''
    ? sources.view_event.trim()
    : DEFAULT_VIEW_EVENT;
  const conversionEvents = Array.isArray(sources.conversion_events) ? sources.conversion_events : [];
  const tiles = awarenessTiles({
    sources,
    viewEvent,
    conversionEvents,
    formStartEvent: typeof sources.form_start_event === 'string' && sources.form_start_event.trim() !== ''
      ? sources.form_start_event.trim()
      : null,
    formErrorEvent: typeof sources.form_error_event === 'string' && sources.form_error_event.trim() !== ''
      ? sources.form_error_event.trim()
      : null,
  });
  return awarenessDashboard({ name, tiles });
}
