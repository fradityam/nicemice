import type { CSSProperties } from 'react';
import type { Language } from '../../invitations/language';

// The line under every template's RSVP button, linking to the privacy policy on nicemice.id
// (a full address: the policy opens in a new tab, and the invitation stays open). It speaks
// the couple's language (greetingLanguage: English with 'Dear'), not the theme's. Each
// template gives it its own font, muted color and place (`className`, `style`); the link is
// underlined and inherits that color.

const PRIVACY_URL = 'https://nicemice.id/kebijakan-privasi';

const TEXT: Record<Language, { before: string; link: string; after: string; newTab: string }> = {
  id: { before: 'Dengan mengirim, data kamu dipakai sesuai ', link: 'Kebijakan Privasi Nice Mice', after: '.', newTab: ' (membuka tab baru)' },
  en: { before: 'By submitting, your details are handled under the ', link: 'Nice Mice Privacy Policy', after: '.', newTab: ' (opens in a new tab)' },
};

export default function RsvpPrivacyNote({ lang, className, style }: { lang: Language; className: string; style?: CSSProperties }) {
  const text = TEXT[lang];
  return (
    <p className={className} style={style}>
      {text.before}
      <a href={PRIVACY_URL} target="_blank" rel="noopener" className="underline underline-offset-2">
        {text.link}
        <span className="sr-only">{text.newTab}</span>
      </a>
      {text.after}
    </p>
  );
}
