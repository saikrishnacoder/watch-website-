import { site } from "../config/site";
import { ViewingForm } from "../components/forms/ViewingForm";
import { Reveal } from "../components/ui/Reveal";

export function Boutique() {
  return (
    <div className="page">
      <section className="page-hero">
        <div className="eyebrow">Boutiques</div>
        <h1 className="display">Come closer to the work.</h1>
        <p className="lede">
        Five houses — Geneva, Paris, London, New York and Tokyo. Private viewings by appointment.
        </p>
      </section>
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="boutique-grid">
          {site.boutiques.map((house, index) => (
            <Reveal key={house.city} delay={index * 0.08} className="boutique-card">
              <h2 className="boutique-city">{house.city}</h2>
              <p>{house.address}</p>
              <p>{house.hours}</p>
              <p>{house.phone}</p>
            </Reveal>
          ))}
        </div>
        <div className="appointment">
          <div>
            <div className="eyebrow">Private viewing</div>
            <h2 className="display" style={{ fontSize: "clamp(36px, 4vw, 56px)", marginBottom: 16 }}>
              Book an hour with us.
            </h2>
            <p className="lede">
              Tell us which piece you wish to meet. We will prepare the tray, the papers, and a quiet room.
            </p>
          </div>
          <ViewingForm />
        </div>
      </section>
    </div>
  );
}
