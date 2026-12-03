import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiRequest } from "../../api";
import { useOrderCart } from "../../context/OrderCartContext";
import ContentImage from "../../components/ContentImage";
import LoadingSkeleton from "../../components/LoadingSkeleton";

const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function categoryId(item) {
  return typeof item.categoryId === "object" ? item.categoryId?._id : item.categoryId;
}

export default function Menu({ publicView = false }) {
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState("");
  const { hash } = useLocation();
  const Page = publicView ? "section" : "main";

  useEffect(() => {
    let active = true;
    apiRequest("/menu/catalog")
      .then((result) => { if (active) setCatalog(result); })
      .catch(() => { if (active) setError("The menu is temporarily unavailable. Try refreshing the page."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (catalog && hash === "#offers") document.getElementById("offers")?.scrollIntoView();
  }, [catalog, hash]);

  const uncategorized = catalog?.items.filter((item) =>
    !catalog.categories.some((category) => category._id === categoryId(item)));

  return (
    <Page className={`${publicView ? "content-page" : "operations-page"} customer-menu-page`}>
      <div className="page-heading-row">
        <h1>Menu &amp; Daily Offers</h1>
        {publicView && <Link className="button" to="/user/menu">Sign in to order</Link>}
      </div>
      {error && <p role="alert" className="notice">{error}</p>}
      {!catalog && !error && <LoadingSkeleton label="Loading menu" />}
      {catalog && <>
        <section className="customer-categories" aria-label="Menu categories">
          {catalog.categories.map((category) => {
            const items = catalog.items.filter((item) => categoryId(item) === category._id);
            if (!items.length) return null;
            return (
              <section className="category-section" key={category._id}>
                <header className="category-banner">
                  <div><h2>{category.name}</h2>{category.description && <p>{category.description}</p>}</div>
                  <ContentImage src={category.bannerUrl} />
                </header>
                <div className="card-grid">
                  {items.map((item) => <CatalogueItem item={item} key={item._id} publicView={publicView} />)}
                </div>
              </section>
            );
          })}
          {uncategorized.length > 0 && <section className="category-section">
            <h2>Other menu items</h2>
            <div className="card-grid">
              {uncategorized.map((item) => <CatalogueItem item={item} key={item._id} publicView={publicView} />)}
            </div>
          </section>}
          {catalog.items.length === 0 && <p className="empty-state">No menu items are available right now.</p>}
        </section>
        <section id="offers" className="offer-section">
          <h2>Wi-Fi &amp; Snack Offers</h2>
          {catalog.offers.length === 0 ? <p className="empty-state">No offers are available today.</p> :
            <div className="card-grid">
              {catalog.offers.map((offer) => <CatalogueItem item={offer} key={offer._id} itemType="offer" publicView={publicView} />)}
            </div>}
        </section>
      </>}
    </Page>
  );
}

function CatalogueItem({ item, itemType = "menu", publicView }) {
  const name = item.name || item.title;
  return (
    <article className="operation-card catalogue-item">
      <ContentImage src={item.imageUrl} width="352" height="220" />
      <div className="card-heading"><h3>{name}</h3><strong>{money.format(item.price)}</strong></div>
      {item.description && <p>{item.description}</p>}
      <ul className="item-specs" aria-label="Item details">
        <li>GST {item.taxRate}%</li>
        {item.rewardPoints > 0 && <li>{item.rewardPoints} reward points</li>}
        {itemType === "offer" && <li>{item.wifiHours} hr Wi-Fi for {item.deviceMultiplier} {item.deviceMultiplier === 1 ? "device" : "devices"}</li>}
      </ul>
      {!publicView && <ItemControls itemType={itemType} item={item} name={name} />}
    </article>
  );
}

function ItemControls({ itemType, item, name }) {
  const { addItem, increment, decrement, quantityFor } = useOrderCart();
  const quantity = quantityFor(itemType, item._id);

  return (
    <div className="item-order-controls" role="group" aria-label={`Table order controls for ${name}`}>
      <span>{quantity ? "In your order" : "Quantity"}</span>
      <div className="quantity-stepper">
        <button type="button" className="quantity-button" aria-label={`Remove one ${name}`} disabled={quantity === 0} onClick={() => decrement(itemType, item._id)}>−</button>
        <output aria-label={`${name} selected quantity`}>{quantity}</output>
        <button type="button" className="quantity-button is-add" aria-label={`Add one ${name}`} onClick={() => quantity ? increment(itemType, item._id) : addItem(itemType, item)}>+</button>
      </div>
    </div>
  );
}
