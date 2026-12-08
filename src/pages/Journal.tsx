import { Link } from "react-router-dom";
import { site } from "../config/site";
import { Reveal } from "../components/ui/Reveal";
import { Picture } from "../components/ui/Picture";

function ReadTime({ minutes }: { minutes: number }) {
  return <span className="journal-reading">{minutes} min read</span>;
}

export function Journal() {
  const [featured, ...archive] = site.journal;

  return (
    <div className="page journal-page">
      <header className="journal-masthead">
        <div className="eyebrow">Journal · {site.journal.length} essays</div>
        <h1 className="display">Notes from the maison.</h1>
        <div className="journal-masthead-row">
          <p className="lede">
            The kiln, the calibre bench and the wrist — written from the rue du Rhône, and never in a
            hurry.
          </p>
          <a className="journal-feed-link" href="/rss.xml" type="application/rss+xml">
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
              <path
                d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="5.5" cy="18.5" r="1.8" fill="currentColor" />
            </svg>
            Journal feed
          </a>
        </div>
      </header>

      {featured && (
        <section className="section journal-featured" aria-label="Latest essay">
          <Reveal>
            <article className="journal-feature">
              <Link className="journal-feature-media" to={`/journal/${featured.slug}`} tabIndex={-1}>
                <Picture
                  src={featured.image}
                  alt={featured.imageAlt}
                  sizes="(min-width: 1024px) 58vw, 92vw"
                  priority
                />
              </Link>
              <div className="journal-feature-body">
                <p className="journal-meta">
                  <span className="journal-tag">{featured.category}</span>
                  <time dateTime={featured.published}>{featured.date}</time>
                </p>
                <h2 className="journal-feature-title">
                  <Link to={`/journal/${featured.slug}`}>{featured.title}</Link>
                </h2>
                <p className="journal-feature-excerpt">{featured.excerpt}</p>
                <p className="journal-byline">
                  <span className="journal-byline-name">{featured.author.name}</span>
                  <span>{featured.author.role}</span>
                </p>
                <div className="journal-feature-foot">
                  <ReadTime minutes={featured.readingMinutes} />
                  <Link className="section-link" to={`/journal/${featured.slug}`}>
                    Read the essay
                  </Link>
                </div>
              </div>
            </article>
          </Reveal>
        </section>
      )}

      <section className="section journal-archive" aria-labelledby="journal-archive-heading">
        <div className="section-head">
          <div>
            <h2 id="journal-archive-heading" className="display">
              The archive
            </h2>
            <p>Every essay the maison has published, newest first.</p>
          </div>
          <a className="section-link" href="/rss.xml">
            Subscribe by RSS
          </a>
        </div>

        <ol className="journal-list">
          {archive.map((article, index) => (
            <li key={article.slug}>
              <Reveal delay={index * 0.06}>
                <article className="journal-row">
                  <Link className="journal-row-media" to={`/journal/${article.slug}`} tabIndex={-1}>
                    <Picture
                      src={article.image}
                      alt={article.imageAlt}
                      sizes="(min-width: 1024px) 22vw, 34vw"
                    />
                  </Link>
                  <div className="journal-row-body">
                    <p className="journal-meta">
                      <span className="journal-tag">{article.category}</span>
                      <time dateTime={article.published}>{article.date}</time>
                    </p>
                    <h3 className="journal-row-title">
                      <Link to={`/journal/${article.slug}`}>{article.title}</Link>
                    </h3>
                    <p className="journal-row-excerpt">{article.excerpt}</p>
                    <p className="journal-byline">
                      <span className="journal-byline-name">{article.author.name}</span>
                      <span>{article.author.role}</span>
                      <ReadTime minutes={article.readingMinutes} />
                    </p>
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
