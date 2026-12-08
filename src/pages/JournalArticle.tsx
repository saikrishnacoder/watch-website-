import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { getProduct, site } from "../config/site";
import { journalContents, journalNeighbours } from "../data";
import { NotFound } from "./NotFound";
import { Picture } from "../components/ui/Picture";
import { ProductCard } from "../components/ui/ProductCard";

export function JournalArticle() {
  const { slug = "" } = useParams();
  const article = site.journal.find((item) => item.slug === slug);

  useEffect(() => {
    if (!article) return;
    window.scrollTo(0, 0);
  }, [article]);

  if (!article) return <NotFound />;

  const contents = journalContents(article);
  const { previous, next } = journalNeighbours(article.slug);
  const related = article.relatedWatches.map(getProduct).filter((item) => item !== undefined);
  const firstCollection = related[0]?.collectionSlug;

  return (
    <div className="page">
      <article className="article-editorial">
        <nav className="crumbs article-crumbs" aria-label="Breadcrumb">
          <ol>
            <li>
              <Link to="/">Home</Link>
            </li>
            <li>
              <Link to="/journal">Journal</Link>
            </li>
            <li aria-current="page">{article.title}</li>
          </ol>
        </nav>

        <header className="article-header">
          <p className="eyebrow">
            {article.category} · {article.readingMinutes} min read
          </p>
          <h1 className="display">{article.title}</h1>
          <p className="article-standfirst">{article.excerpt}</p>
          <div className="article-byline">
            <p className="article-author">
              <span className="journal-byline-name">{article.author.name}</span>
              <span className="article-author-role">{article.author.role}</span>
            </p>
            <dl className="article-dates">
              <div>
                <dt>Published</dt>
                <dd>
                  <time dateTime={article.published}>{article.date}</time>
                </dd>
              </div>
              <div>
                <dt>Reading time</dt>
                <dd>
                  {article.readingMinutes} {article.readingMinutes === 1 ? "minute" : "minutes"}
                </dd>
              </div>
            </dl>
          </div>
        </header>

        <figure className="article-figure">
          <Picture
            src={article.image}
            alt={article.imageAlt}
            sizes="(min-width: 1200px) 1040px, 94vw"
            priority
          />
          <figcaption>{article.imageAlt}</figcaption>
        </figure>

        <div className={`article-columns ${contents.length ? "has-toc" : ""}`}>
          {contents.length > 0 && (
            <nav className="article-toc" aria-labelledby="article-toc-heading">
              <h2 id="article-toc-heading">On this page</h2>
              <ol>
                {contents.map((section, index) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>
                      <span aria-hidden="true" className="article-toc-index">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {section.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <div className="article-body">
            <p className="article-lead">{article.intro}</p>
            {article.sections.map((section) => (
              <section key={section.id} id={section.id} className="article-section">
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </section>
            ))}
          </div>
        </div>

        {related.length > 0 && (
          <section className="related article-related" aria-labelledby="article-related-heading">
            <div className="section-head">
              <div>
                <h2 id="article-related-heading" className="display">
                  Related watches
                </h2>
                <p>Pieces the essay refers to, from the maison’s current lines.</p>
              </div>
              {firstCollection && (
                <Link className="section-link" to={`/collection/${firstCollection}`}>
                  The {related[0]?.collection} line
                </Link>
              )}
            </div>
            <div className="product-grid">
              {related.map((product, index) => (
                <ProductCard key={product.slug} product={product} index={index} />
              ))}
            </div>
          </section>
        )}

        {(previous || next) && (
          <nav className="article-nav" aria-label="More essays">
            {previous ? (
              <Link className="article-nav-link" to={`/journal/${previous.slug}`} rel="prev">
                <span className="article-nav-dir">Previous essay</span>
                <span className="article-nav-title">{previous.title}</span>
                <span className="article-nav-meta">
                  {previous.category} · <time dateTime={previous.published}>{previous.date}</time>
                </span>
              </Link>
            ) : (
              <span className="article-nav-empty" aria-hidden="true" />
            )}
            {next ? (
              <Link className="article-nav-link is-next" to={`/journal/${next.slug}`} rel="next">
                <span className="article-nav-dir">Next essay</span>
                <span className="article-nav-title">{next.title}</span>
                <span className="article-nav-meta">
                  {next.category} · <time dateTime={next.published}>{next.date}</time>
                </span>
              </Link>
            ) : (
              <span className="article-nav-empty" aria-hidden="true" />
            )}
          </nav>
        )}
      </article>
    </div>
  );
}
