// The app shell: header, navigation, language and theme, and the screen for
// the current hash route.
import { lazy, Suspense, useEffect, useState } from 'react';
import { setLocale, useLocale, useT, type Key } from '../i18n';
import { parseRoute, useHash, type Route } from './router';
import { Landing } from './screens/Landing';

// The landing page ships in the first bundle; the other screens load when
// first visited, so a visitor who only reads the landing downloads less.
const About = lazy(() => import('./screens/About').then((m) => ({ default: m.About })));
const Accuracy = lazy(() => import('./screens/Accuracy').then((m) => ({ default: m.Accuracy })));
const Choose = lazy(() => import('./screens/Choose').then((m) => ({ default: m.Choose })));
const Editor = lazy(() => import('./screens/Editor').then((m) => ({ default: m.Editor })));
const Input = lazy(() => import('./screens/Input').then((m) => ({ default: m.Input })));
import { Mark, Moon, Sun } from './ui/icons';

const NAV: { href: string; key: Key; pages: Route['page'][] }[] = [
  { href: '#/app', key: 'nav.app', pages: ['input', 'choose', 'editor'] },
  { href: '#/precisao', key: 'nav.accuracy', pages: ['accuracy'] },
  { href: '#/sobre', key: 'nav.about', pages: ['about'] },
];

export function App() {
  const hash = useHash();
  const route = parseRoute(hash);
  const t = useT();
  const locale = useLocale();

  useEffect(() => {
    document.documentElement.lang = locale === 'pt' ? 'pt-PT' : 'en';
  }, [locale]);

  // A new screen starts at the top; the editor manages its own viewport.
  useEffect(() => {
    if (route.page !== 'editor') window.scrollTo(0, 0);
  }, [route.page]);

  return (
    <div className={`shell page-${route.page}`}>
      <a className="skip" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        {t('skip.main')}
      </a>
      <header className="bar">
        <a className="brand" href="#/" aria-label={t('nav.home')}>
          <Mark />
          <span>Code2Diagram</span>
        </a>
        <nav className="nav" aria-label="Code2Diagram">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} aria-current={n.pages.includes(route.page) ? 'page' : undefined}>
              {t(n.key)}
            </a>
          ))}
        </nav>
        <div className="bar-tools">
          <div className="lang" role="group" aria-label={t('ui.language')}>
            {(['pt', 'en'] as const).map((l) => (
              <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)} lang={l}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <UiThemeToggle />
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <Suspense fallback={null}>
          <Screen route={route} />
        </Suspense>
      </main>
    </div>
  );
}

function Screen({ route }: { route: Route }) {
  switch (route.page) {
    case 'landing':
      return <Landing />;
    case 'input':
      return <Input />;
    case 'choose':
      return <Choose project={route.project} />;
    case 'editor':
      return <Editor project={route.project} kind={route.kind} theme={route.theme} />;
    case 'accuracy':
      return <Accuracy />;
    case 'about':
      return <About />;
  }
}

function UiThemeToggle() {
  const t = useT();
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try {
      localStorage.setItem('code2diagram.ui-theme', next ? 'dark' : 'light');
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  };
  return (
    <button type="button" className="icon" aria-label={t(dark ? 'ui.theme.light' : 'ui.theme.dark')} onClick={flip}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
