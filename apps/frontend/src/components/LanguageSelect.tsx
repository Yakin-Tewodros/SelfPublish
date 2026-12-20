import { useEffect, useState } from 'react';

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'am', label: 'አማርኛ (Amharic)' },
  { code: 'om', label: 'Afaan Oromoo' },
  { code: 'ti', label: 'ትግርኛ (Tigrinya)' },
  { code: 'fr', label: 'Français' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' },
  { code: 'ar', label: 'العربية' },
  { code: 'sw', label: 'Kiswahili' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'zh-CN', label: '中文' },
] as const;

declare global {
  interface Window {
    google?: {
      translate?: {
        TranslateElement: new (
          options: {
            pageLanguage: string;
            autoDisplay?: boolean;
            includedLanguages?: string;
          },
          elementId: string,
        ) => unknown;
      };
    };
    googleTranslateElementInit?: () => void;
  }
}

const SCRIPT_ID = 'google-translate-script';
const CONTAINER_ID = 'google_translate_element';

function readCurrentLang(): string {
  const match = document.cookie.match(/(?:^|;\s*)googtrans=\/[^/]+\/([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : 'en';
}

function setGoogTransCookie(lang: string) {
  const host = window.location.hostname;
  if (lang !== 'en') {
    const value = `/en/${lang}`;
    document.cookie = `googtrans=${value}; path=/`;
    document.cookie = `googtrans=${value}; path=/; domain=${host}`;
    document.cookie = `googtrans=${value}; path=/; domain=.${host}`;
  } else {
    document.cookie = 'googtrans=; path=/; max-age=0';
    document.cookie = `googtrans=; path=/; domain=${host}; max-age=0`;
    document.cookie = `googtrans=; path=/; domain=.${host}; max-age=0`;
  }
}

export function GoogleTranslateMount() {
  useEffect(() => {
    window.googleTranslateElementInit = () => {
      const container = document.getElementById(CONTAINER_ID);
      if (
        !container ||
        container.childElementCount > 0 ||
        !window.google?.translate?.TranslateElement
      ) {
        return;
      }
      new window.google.translate.TranslateElement(
        {
          pageLanguage: 'en',
          autoDisplay: false,
          includedLanguages: LANGUAGES.map((l) => l.code).join(','),
        },
        CONTAINER_ID,
      );
    };

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src =
        'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      document.body.append(script);
    } else if (window.google?.translate?.TranslateElement) {
      window.googleTranslateElementInit();
    }
  }, []);

  return <div id={CONTAINER_ID} className="google-translate-hidden" aria-hidden="true" />;
}

export function LanguageSelect({ className = '' }: { className?: string }) {
  const [lang, setLang] = useState(readCurrentLang);

  function handleChange(nextLang: string) {
    setLang(nextLang);
    setGoogTransCookie(nextLang);
    if (nextLang === 'en') {
      window.location.reload();
      return;
    }
    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = nextLang;
      combo.dispatchEvent(new Event('change'));
    } else {
      window.location.reload();
    }
  }

  return (
    <select
      className={`language-select notranslate${className ? ` ${className}` : ''}`}
      translate="no"
      aria-label="Translate page"
      value={lang}
      onChange={(e) => handleChange(e.target.value)}
    >
      {LANGUAGES.map((item) => (
        <option key={item.code} value={item.code}>
          {item.label}
        </option>
      ))}
    </select>
  );
}
