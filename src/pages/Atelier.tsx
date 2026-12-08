import { KineticGallery } from "../components/motion/KineticGallery";
import { site } from "../config/site";
import { Reveal } from "../components/ui/Reveal";
import { Newsletter } from "../components/sections/Newsletter";
import { Picture } from "../components/ui/Picture";

export function Atelier() {
  return (
    <div className="page">
      <section className="page-hero">
        <div className="eyebrow">{site.atelier.eyebrow}</div>
        <h1 className="display">{site.atelier.title}</h1>
        <p className="lede">{site.atelier.intro}</p>
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="timeline">
          {site.atelier.chapters.map((chapter, index) => (
            <Reveal key={chapter.title} delay={index * 0.06} className="chapter">
              <strong>{chapter.year}</strong>
              <div>
                <h2 className="chapter-title">{chapter.title}</h2>
                <p>{chapter.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="section">
        <Reveal>
          <div className="section-head">
            <div>
              <div className="eyebrow">The calibre, moving</div>
              <h2 className="display">The balance, in motion.</h2>
            </div>
          </div>
        </Reveal>
        <KineticGallery featured={["balance.svg", "constellation.svg", "pendulum.svg"]} />
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="gallery">
          {site.atelier.gallery.map((image) => (
            <figure key={image.caption}>
              <Picture src={image.src} alt={image.alt} sizes="(min-width: 900px) 45vw, 100vw" />
              <figcaption>{image.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <Newsletter />
    </div>
  );
}
