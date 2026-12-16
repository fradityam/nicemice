import BlogLayout, { DateText } from './BlogLayout';
import type { LegalPageData } from './types';

// A legal page (/syarat-ketentuan, /kebijakan-privasi, from content/pages/<slug>.md): the
// title and its dates, a table of contents of the numbered sections, then the text. The
// contents are a sticky rail beside the text on wide screens, and a list that opens on top on
// phones; only one of the two is shown (legal.css). Styles: src/blog/legal.css.

// Marks the rail's link to the section being read (aria-current): the last heading above the
// middle of the screen, where a jump from the contents puts it.
const TOC_SCRIPT = `(function () {
  var links = document.querySelectorAll('.legal-rail a[href^="#"]');
  if (!links.length) return;
  var byId = {};
  Array.prototype.forEach.call(links, function (a) { byId[decodeURIComponent(a.hash.slice(1))] = a; });
  var headings = Object.keys(byId).map(function (id) { return document.getElementById(id); }).filter(Boolean);
  var current, queued;
  function update() {
    queued = false;
    var line = window.innerHeight / 2;
    var active = null;
    headings.forEach(function (h) { if (h.getBoundingClientRect().top <= line) active = h; });
    var link = active && byId[active.id];
    if (link === current) return;
    if (current) current.removeAttribute('aria-current');
    if (link) link.setAttribute('aria-current', 'location');
    current = link;
  }
  window.addEventListener('scroll', function () {
    if (!queued) { queued = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
})();`;

function TocList({ toc }: { toc: LegalPageData['toc'] }) {
  return (
    <ol>
      {toc.map(({ id, text }) => {
        const [, number, label] = text.match(/^(\d+)\.\s+(.*)$/) ?? [, '', text];
        return (
          <li key={id}>
            <a href={`#${id}`}>
              <span className="legal-toc-number" aria-hidden="true">
                {number}
              </span>
              <span className="sr-only">{number}. </span>
              {label}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

export default function LegalPage(data: LegalPageData) {
  return (
    <BlogLayout head={data.head} assets={data.assets} mainClass="nm-blog nm-legal" script={TOC_SCRIPT}>
      <header className="legal-header">
        <nav className="blog-breadcrumb" aria-label="Breadcrumb">
          <ol>
            <li>
              <a href="/">Beranda</a>
            </li>
            <li>
              <span aria-current="page">{data.title}</span>
            </li>
          </ol>
        </nav>
        <h1>{data.title}</h1>
        <p className="legal-dates">
          <span>
            Terakhir diperbarui <DateText date={data.updated} />
          </span>
          {data.effective && (
            <span>
              Berlaku sejak <DateText date={data.effective} />
            </span>
          )}
        </p>
      </header>

      <div className="legal-layout">
        {data.toc.length > 0 && (
          <>
            <details className="legal-toc legal-toc-mobile">
              <summary>Daftar isi</summary>
              <nav aria-label="Daftar isi">
                <TocList toc={data.toc} />
              </nav>
            </details>
            <nav className="legal-toc legal-rail" aria-label="Daftar isi">
              <p className="legal-toc-title" aria-hidden="true">
                Daftar isi
              </p>
              <TocList toc={data.toc} />
            </nav>
          </>
        )}
        <div className="blog-body legal-body" dangerouslySetInnerHTML={{ __html: data.bodyHtml }} />
      </div>
    </BlogLayout>
  );
}
