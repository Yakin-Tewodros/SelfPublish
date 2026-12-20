import type { User } from '../types';
import { navigate } from '../utils/navigation';
import { LanguageSelect } from './LanguageSelect';

export function Footer({ user }: { user: User | null }) {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div className="footer-brand">
          <button
            className="brand notranslate"
            translate="no"
            onClick={() => navigate('home')}
          >
            <span className="brand-mark">
              <img src="../../public/favicon.svg" alt="SelfPublish logo" />
            </span>
            <span>SelfPublish</span>
          </button>
          <p className="footer-tagline">
            Independent books, read online. A quiet shelf for creative writers
            and curious readers.
          </p>
        </div>

        <div className="footer-column">
          <h3>Explore</h3>
          <button className="text-button" onClick={() => navigate('home')}>
            Home
          </button>
          <button className="text-button" onClick={() => navigate('browse')}>
            Browse books
          </button>
          <button className="text-button" onClick={() => navigate('authors')}>
            Authors
          </button>
          {user?.role === 'READER' || user?.role === 'AUTHOR' ? (
            <button className="text-button" onClick={() => navigate('library')}>
              My library
            </button>
          ) : !user ? (
            <button className="text-button" onClick={() => navigate('login')}>
              Sign in
            </button>
          ) : null}
          {user?.role === 'AUTHOR' ? (
            <button className="text-button" onClick={() => navigate('author')}>
              Author studio
            </button>
          ) : user?.role === 'ADMIN' ? (
            <button className="text-button" onClick={() => navigate('admin')}>
              Admin overview
            </button>
          ) : (
            <button className="text-button" onClick={() => navigate('signup')}>
              Publish with us
            </button>
          )}
        </div>

        <div className="footer-column">
          <h3>Support</h3>
          <button className="text-button" onClick={() => navigate('contact')}>
            Contact us
          </button>
          <button className="text-button" onClick={() => navigate('tos')}>
            Terms of service
          </button>
          <button className="text-button" onClick={() => navigate('privacy')}>
            Privacy policy
          </button>
          <a className="footer-email" href="mailto:hello@selfpublish.test">
            hello@selfpublish.test
          </a>
        </div>
      </div>

      <div className="footer-bottom">
        <span>
          © {year}{' '}
          <span className="notranslate" translate="no">
            SelfPublish
          </span>
          . All rights reserved.
        </span>
        <span className="footer-bottom-links">
          <LanguageSelect className="language-select-footer" />
          <button className="text-button" onClick={() => navigate('contact')}>
            Contact
          </button>
          <span aria-hidden="true">·</span>
          <button className="text-button" onClick={() => navigate('tos')}>
            Terms
          </button>
          <span aria-hidden="true">·</span>
          <button className="text-button" onClick={() => navigate('privacy')}>
            Privacy
          </button>
        </span>
      </div>
    </footer>
  );
}
