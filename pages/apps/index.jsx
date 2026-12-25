import Head from 'next/head';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import DelayedTooltip from '../../components/ui/DelayedTooltip';
import AppTooltipContent from '../../components/ui/AppTooltipContent';
import { buildAppMetadata, loadAppRegistry } from '../../lib/appRegistry';

// The desktop has no _next/data/index.json on a static host. A normal
// document navigation also lets Next hydrate the app query before launch.
const DesktopLink = process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true'
  ? 'a'
  : Link;

const AppsPage = () => {
  const [apps, setApps] = useState([]);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [query, setQuery] = useState('');
  const [metadata, setMetadata] = useState({});

  useEffect(() => {
    let isMounted = true;
    setFailed(false);
    loadAppRegistry()
      .then(({ apps: registry, metadata: registryMeta }) => {
        if (!isMounted) return;
        setApps(registry);
        setMetadata(registryMeta);
      })
      .catch(() => {
        if (isMounted) setFailed(true);
      });
    return () => {
      isMounted = false;
    };
  }, [attempt]);

  const filteredApps = useMemo(
    () =>
      apps.filter(
        (app) =>
          !app.disabled &&
          [app.title, app.id, ...(app.tags || [])].some((term) =>
            term.toLowerCase().includes(query.trim().toLowerCase()),
          ),
      ),
    [apps, query],
  );

  return (
    <main className="min-h-screen bg-[#0b111a] text-slate-100">
      <Head>
        <title>Applications | Kali Desktop</title>
      </Head>
      <div className="mx-auto max-w-screen-2xl px-4 py-6 sm:px-8 sm:py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">
            Applications
          </h1>
          <DesktopLink
            href="/"
            {...(DesktopLink === Link ? { prefetch: false } : {})}
            className="rounded-md px-3 py-2 text-sm font-medium text-sky-200 hover:bg-slate-800"
          >
            Back to desktop
          </DesktopLink>
        </div>
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <label htmlFor="app-search" className="sr-only">
            Search apps
          </label>
          <input
            id="app-search"
            aria-label="Search apps"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or category"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-4 py-2 text-white placeholder:text-slate-400 focus:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
          />
          <span role="status" className="text-sm tabular-nums text-slate-300">
            {apps.length
              ? `${filteredApps.length} of ${apps.length}`
              : failed
                ? 'Catalog unavailable'
                : 'Loading applications…'}
          </span>
        </div>
        {failed && (
          <button
            className="rounded border border-sky-300 px-4 py-2"
            onClick={() => retry((n) => n + 1)}
          >
            Retry loading
          </button>
        )}
        {apps.length > 0 && !filteredApps.length && (
          <p>
            No matching applications.{' '}
            <button
              className="text-sky-300 underline"
              onClick={() => setQuery('')}
            >
              Clear search
            </button>
          </p>
        )}
        <div
          id="app-grid"
          data-registry-count={apps.filter((app) => !app.disabled).length}
          tabIndex="-1"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        >
          {filteredApps.map((app) => {
            const meta = metadata[app.id] ?? buildAppMetadata(app);
            return (
              <DelayedTooltip
                key={app.id}
                content={<AppTooltipContent meta={meta} />}
              >
                {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
                  <div
                    ref={ref}
                    onMouseEnter={onMouseEnter}
                    onMouseLeave={onMouseLeave}
                    className="flex min-w-0 flex-col items-center"
                  >
                    <DesktopLink
                      href={meta.path}
                      data-app-id={app.id}
                      {...(DesktopLink === Link ? { prefetch: false } : {})}
                      className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/50 px-2 py-5 text-center transition-colors hover:border-sky-400/70 hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-sky-300"
                      aria-label={app.title}
                      onFocus={onFocus}
                      onBlur={onBlur}
                    >
                      {app.icon && (
                        <Image
                          src={app.icon}
                          alt=""
                          width={64}
                          height={64}
                          sizes="64px"
                          className="h-14 w-14 object-contain sm:h-16 sm:w-16"
                        />
                      )}
                      <span className="mt-3 max-w-full break-words text-base font-medium leading-tight">
                        {app.title}
                      </span>
                    </DesktopLink>
                  </div>
                )}
              </DelayedTooltip>
            );
          })}
        </div>
      </div>
    </main>
  );
};

export default AppsPage;
