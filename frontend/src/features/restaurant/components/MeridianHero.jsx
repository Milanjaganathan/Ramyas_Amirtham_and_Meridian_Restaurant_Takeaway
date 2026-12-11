import { ArrowRight, Leaf, ChefHat, Users, Utensils, ConciergeBell, Gem } from "lucide-react";
import amirthamPhoto from "../../../assets/amirtham-dining-hero.webp";
import meridianPhoto from "../../../assets/meridian-dining-hero.webp";
import amirthamMobile from "../../../assets/amirtham-mobile-hero.webp";
import meridianMobile from "../../../assets/meridian-mobile-hero.webp";
import meridianFood from "../../../assets/meridian-hero-food-composition.webp";
import "./MeridianHero.css";
import "./MeridianAmber.css";

const content = {
  meridian: { photo: meridianPhoto, mobile: meridianMobile, eyebrow: "MERIDIAN RESTAURANT", title: "Dine Your Way.", accent: "Veg or Non-Veg.", description: "A flavourful spread of vegetarian and non-vegetarian favourites, crafted for every palate.", features: [[ConciergeBell, "Wide Menu Selection"], [ChefHat, "Chef’s Specials"], [Users, "Family Dining"], [Utensils, "Dine In & Takeaway"]] },
  amirtham: { photo: amirthamPhoto, mobile: amirthamMobile, eyebrow: "AMIRTHAM • PURE VEGETARIAN", title: "Pure flavours.", accent: "Happy hearts.", description: "Freshly prepared vegetarian favourites, made to brighten your day.", features: [[ChefHat, "Freshly Prepared"], [Leaf, "100% Vegetarian"], [Gem, "Premium Dining Experience"]] },
};

// Only presentation. Restaurant routing, promotion, dynamic category selection and menu data are owned by App.
export function RestaurantHero({ restaurant, header, promotion, children }) {
  const isMeridian = restaurant.slug === "meridian";
  const view = isMeridian ? content.meridian : content.amirtham;
  return (
    <section id="home" className="hospitality-hero" data-hospitality={isMeridian ? "meridian" : "amirtham"} aria-label={`${restaurant.name} restaurant`}>
      <div className="hospitality-stage">
        <picture className="hospitality-picture">
          <source media="(max-width: 700px)" srcSet={view.mobile} type="image/webp" />
          <img className="hospitality-photo" src={view.photo} width="902" height="380" alt="" fetchPriority="high" loading="eager" />
        </picture>
        <div className="hospitality-shade" aria-hidden="true" />
        {header}
        <div className="hospitality-content">
          <div className="hospitality-eyebrow">{!isMeridian && <Leaf size={19} aria-hidden="true" />}<span>{view.eyebrow}</span></div>
          <h1>{view.title}<span>{view.accent}</span></h1>
          <p>{view.description}</p>
          <a className="hospitality-cta" href="#menu">Explore Our Menu <ArrowRight size={22} aria-hidden="true" /></a>
          {promotion && <div className="hospitality-promotion">{promotion}</div>}
        </div>
        <div className="hospitality-bottom">
          {isMeridian && <img className="hospitality-food" src={meridianFood} width="370" height="144" alt="Chicken biryani, grilled chicken and curry" decoding="async" />}
          <ul className="hospitality-features" aria-label="Restaurant highlights">
            {view.features.map(([Icon, label]) => <li key={label}><Icon size={29} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></li>)}
          </ul>
        </div>
      </div>
      {children}
    </section>
  );
}

export default function MeridianHero({ restaurant, header, promotion, children }) {
  const view = content.meridian;
  return (
    <section id="home" className="hospitality-hero meridian-amber" data-hospitality="meridian" aria-label={`${restaurant.name} restaurant`}>
      <picture className="amber4-picture">
        <source media="(max-width: 700px)" srcSet={view.mobile} type="image/webp" />
        <img className="amber4-photo" onLoad={(event) => { event.currentTarget.dataset.heroLoaded = "true"; }} src={view.photo} width="902" height="380" alt="" fetchPriority="high" loading="eager" />
      </picture>
      <div className="amber4-shade" aria-hidden="true" />
      {header}
      <div className="amber4-content">
        <div className="amber4-eyebrow">{view.eyebrow}</div>
        <h1>{view.title}<em>{view.accent}</em></h1>
        <p className="amber4-desc">{view.description}</p>
        <a className="amber4-cta" href="#menu">Explore Our Menu <ArrowRight size={20} strokeWidth={1.6} aria-hidden="true" /></a>
        <ul className="amber4-features" aria-label="Restaurant highlights">
          {view.features.map(([Icon, label]) => <li key={label}><Icon size={26} strokeWidth={1.6} aria-hidden="true" /><span>{label}</span></li>)}
        </ul>
        {promotion && <div className="hospitality-promotion">{promotion}</div>}
      </div>
      {children}
    </section>
  );
}
