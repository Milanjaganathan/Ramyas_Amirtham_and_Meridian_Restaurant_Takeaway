import { ArrowRight, ChefHat, Leaf, Gem } from "lucide-react";
import photo from "../../../assets/amirtham-dining-hero.webp";
import mobile from "../../../assets/amirtham-mobile-hero.webp";
import "./AmirthamIvory.css";

const features = [[ChefHat, "Freshly Prepared"], [Leaf, "100% Vegetarian"], [Gem, "Premium Dining Experience"]];
export default function AmirthamHero({ restaurant, header, promotion, children }) {
  return (
    <section id="home" className="hospitality-hero amirtham-botanical" data-hospitality="amirtham" aria-label={`${restaurant.name} restaurant`}>
      <picture className="botanical2-picture">
        <source media="(max-width: 700px)" srcSet={mobile} type="image/webp" />
        <img className="botanical2-photo" onLoad={(event) => { event.currentTarget.dataset.heroLoaded = "true"; }} src={photo} width="902" height="380" alt="" fetchPriority="high" loading="eager" />
      </picture>
      <div className="botanical2-shade" aria-hidden="true" />
      {header}
      <div className="botanical2-content">
        <div className="botanical2-eyebrow">AMIRTHAM • PURE VEGETARIAN</div>
        <h1>Pure flavours.<em>Happy hearts.</em></h1>
        <p className="botanical2-desc">Freshly prepared vegetarian favourites, made to brighten your day.</p>
        <a className="botanical2-cta" href="#menu">Explore Our Menu <ArrowRight size={20} strokeWidth={1.6} aria-hidden="true" /></a>
        <ul className="botanical2-features" aria-label="Restaurant highlights">
          {features.map(([Icon, label]) => <li key={label}><Icon size={26} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></li>)}
        </ul>
        {promotion && <div className="hospitality-promotion">{promotion}</div>}
      </div>
      {children}
    </section>
  );
}
