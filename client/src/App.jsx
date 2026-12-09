import { useEffect, useState } from 'react';
import { orgSession, adminSession } from './lib/session.js';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Dashboard from './pages/Dashboard.jsx';
import EventWizard from './pages/EventWizard.jsx';
import EventEdit from './pages/EventEdit.jsx';
import EventManage from './pages/EventManage.jsx';
import PublicEvent from './pages/PublicEvent.jsx';
import TicketPage from './pages/TicketPage.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import AdminPanel from './pages/AdminPanel.jsx';

function parseHash() {
  const raw = (window.location.hash || '#/').replace(/^#/, '') || '/';
  const parts = raw.split('/').filter(Boolean);
  return { path: raw, parts };
}

function Topbar({ isAdminSection }) {
  const org = orgSession.org;
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#/">
          <span className="brand-mark">Evently<span>.</span></span>
          <span className="brand-tag">Events, minus the fuss</span>
        </a>
        <nav className="topnav" aria-label="Main">
          <a href="#/">Events</a>
          {isAdminSection ? (
            // Admin pages show only the admin session — the organiser
            // session (and its sign-out) belongs on organiser pages.
            adminSession.loggedIn ? (
              <>
                <a href="#/admin">Admin</a>
                <span className="nav-user">Admin</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    adminSession.clear();
                    window.location.hash = '#/admin/login';
                  }}
                >
                  Admin sign out
                </button>
              </>
            ) : null
          ) : (
            <>
              {orgSession.loggedIn ? (
                <>
                  <a href="#/dashboard">Dashboard</a>
                  <a href="#/events/new">Create event</a>
                  <span className="nav-user">{org?.name || org?.email}</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      orgSession.clear();
                      window.location.hash = '#/';
                    }}
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <a href="#/login">Sign in</a>
                  <a href="#/signup">Sign up</a>
                </>
              )}
              <a href="#/admin/login">Admin</a>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <span>
          <strong style={{ fontFamily: 'Georgia, serif' }}>Evently.</strong> Event management &amp; registration, built for organisers.
        </span>
        <span>
          <a href="#/">Browse events</a> · <a href="#/login">Organiser sign in</a> · <a href="#/admin/login">Admin</a>
        </span>
      </div>
    </footer>
  );
}

export default function App() {
  const [route, setRoute] = useState(parseHash);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Route guards run as an effect so render stays pure.
  useEffect(() => {
    const { parts: p } = route;
    const orgOnly = p[0] === 'dashboard' || (p[0] === 'events' && (p[1] === 'new' || p[2] === 'edit' || p[2] === 'manage'));
    if (orgOnly && !orgSession.loggedIn) window.location.hash = '#/login';
    if (p[0] === 'admin' && p[1] !== 'login' && !adminSession.loggedIn) {
      window.location.hash = '#/admin/login';
    }
  }, [route]);

  const { parts } = route;
  const [first, second, third] = parts;

  let page;
  let needsOrg = false;
  let needsAdmin = false;

  if (parts.length === 0) {
    page = <Home />;
  } else if (first === 'login') {
    page = orgSession.loggedIn ? <Dashboard /> : <Login />;
  } else if (first === 'signup') {
    page = orgSession.loggedIn ? <Dashboard /> : <Signup />;
  } else if (first === 'dashboard') {
    needsOrg = true;
    page = <Dashboard />;
  } else if (first === 'events' && second === 'new') {
    needsOrg = true;
    page = <EventWizard draftId={third || null} />;
  } else if (first === 'events' && third === 'edit') {
    needsOrg = true;
    page = <EventEdit eventId={second} />;
  } else if (first === 'events' && third === 'manage') {
    needsOrg = true;
    page = <EventManage eventId={second} />;
  } else if (first === 'event' && second) {
    page = <PublicEvent slug={second} />;
  } else if (first === 'ticket' && second) {
    page = <TicketPage registrationId={second} />;
  } else if (first === 'admin' && second === 'login') {
    page = adminSession.loggedIn ? <AdminPanel /> : <AdminLogin />;
  } else if (first === 'admin') {
    needsAdmin = true;
    page = <AdminPanel />;
  } else {
    page = (
      <div className="container page">
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          <h1>Page not found</h1>
          <p className="card-sub">That link doesn&rsquo;t lead anywhere on Evently.</p>
          <a className="btn btn-primary" href="#/">Back to events</a>
        </div>
      </div>
    );
  }

  // Route guards: unauthenticated visitors see the login screen instead.
  if (needsOrg && !orgSession.loggedIn) {
    page = <Login />;
  }
  if (needsAdmin && !adminSession.loggedIn) {
    // Org accounts are redirected away from /admin — they belong on the
    // organiser dashboard, not the platform panel.
    page = <AdminLogin />;
  }

  return (
    <div>
      <Topbar isAdminSection={parts[0] === 'admin'} />
      <main>{page}</main>
      <Footer />
    </div>
  );
}
