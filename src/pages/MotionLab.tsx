import { WatchStudio } from "../components/motion/WatchStudio";
import { KineticGallery } from "../components/motion/KineticGallery";
import { CssMotionBoard } from "../components/motion/CssMotionBoard";
import { LissajousCanvas } from "../components/motion/LissajousCanvas";
import { ParticleField } from "../components/motion/ParticleField";
import { site } from "../config/site";
import { Reveal } from "../components/ui/Reveal";

export function MotionLab() {
  return (
    <div className="page motion-page">
      <section className="page-hero motion-hero">
        <ParticleField />
        <div className="eyebrow">Motion studies</div>
        <h1 className="display anim-clip-reveal">
          Motion, <em className="anim-letter-glow">engineered.</em>
        </h1>
        <p className="lede anim-fade-up">
          The escapement, the tourbillon, the hairspring: the parts of a watch that exist only while it runs. Drawn from
          the bench, never from a template.
        </p>
      </section>

      <section className="section">
        <Reveal>
          <div className="section-head">
            <div>
              <div className="eyebrow">The escapement</div>
              <h2 className="display">Nine studies of time at work</h2>
            </div>
            <p>
              Gears, springs, orbits and waves — every curve drawn from the geometry of a movement, then set turning.
            </p>
          </div>
        </Reveal>
        <KineticGallery />
      </section>

      <section className="section live-lissa">
        <Reveal>
          <div className="section-head">
            <div>
              <div className="eyebrow">Harmonics</div>
              <h2 className="display">The three-to-four of a balance</h2>
            </div>
            <p>The harmonic a balance keeps, traced as it breathes: three beats to four.</p>
          </div>
        </Reveal>
        <div className="lissa-frame anim-border-trace">
          <LissajousCanvas />
        </div>
      </section>

      <section className="section">
        <Reveal>
          <div className="section-head">
            <div>
              <div className="eyebrow">The bench</div>
              <h2 className="display">A vocabulary of motion</h2>
            </div>
            <p>Float, pulse, spin, shimmer, glint — twelve studies of how polished metal behaves in light.</p>
          </div>
        </Reveal>
        <CssMotionBoard />
        <p className="motion-note">
          The same studies run through the cards and the opening film. A first visit opens a short, skippable
          introduction; product pages offer a closer look at the case in the round.
        </p>
      </section>

      <section className="section">
        <Reveal>
          <div className="section-head">
            <div>
              <div className="eyebrow">In the round</div>
              <h2 className="display">A watch, in space</h2>
            </div>
            <p>The case at three-quarter view — the volume the atelier models before a single part is cut.</p>
          </div>
        </Reveal>
        <WatchStudio design={site.products[0].design} />
      </section>
    </div>
  );
}
